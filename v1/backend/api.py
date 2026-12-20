"""REST API routes for the Kokoro TTS Studio backend."""

from __future__ import annotations

import asyncio
import base64
import logging
import time
from datetime import datetime
from pathlib import Path
from typing import Annotated, Literal, Optional

import numpy as np
import soundfile as sf
from fastapi import APIRouter, BackgroundTasks, FastAPI, HTTPException, Query, Request
from fastapi.responses import FileResponse, JSONResponse, StreamingResponse
from pydantic import BaseModel, Field

from backend import __version__, config, engine as engine_mod
from backend.engine import EngineError, KokoroEngine, engine

log = logging.getLogger(__name__)
router = APIRouter(prefix="/api")


class GenerateRequest(BaseModel):
    text: str
    voice: str
    speed: float = Field(default=1.0, ge=0.5, le=2.0)
    device: Literal["cpu", "cuda"] = "cpu"


class TokenizeRequest(BaseModel):
    text: str
    language: str


class LookupRequest(BaseModel):
    text: str
    voice: str
    speed: float = Field(default=1.0, ge=0.5, le=2.0)
    device: Literal["cpu", "cuda"] = "cpu"


def _err(status: int, message: str) -> HTTPException:
    return HTTPException(status_code=status, detail=message)


def _run_payload(run: dict) -> dict:
    run = dict(run)
    run["audio_url"] = f"/api/history/{run['id']}/audio"
    run["download_url"] = f"/api/history/{run['id']}/audio?download=1"
    return run


# ------------------------------------------------------------------ system

@router.get("/health")
def health() -> dict:
    files_ok = KokoroEngine.model_ready_files()
    voices = KokoroEngine.voice_names()
    return {
        "status": "ok",
        "version": __version__,
        "model_dir": str(config.MODEL_DIR),
        "model_files_present": files_ok,
        "model_state": engine.state,
        "model_message": engine.state_message,
        "cuda_available": KokoroEngine.cuda_available(),
        "devices": KokoroEngine.devices(),
        "sample_rate": config.SAMPLE_RATE,
        "voice_count": len(voices),
        "language_count": len(engine_mod.LANGUAGES),
        "voices_for_language": {
            name: KokoroEngine.voices_for_language(name) for name in engine_mod.LANGUAGES
        },
        "server_time": datetime.now().astimezone().isoformat(timespec="seconds"),
    }


@router.get("/samples")
def samples() -> dict:
    return {
        "quotes": engine_mod.QUOTES,
        "gatsby": engine_mod.GATSBY,
        "frankenstein": engine_mod.FRANKENSTEIN,
        "emotional_prompts": engine_mod.EMOTIONAL_PROMPTS,
    }


# ----------------------------------------------------------------- tokenize

@router.post("/tokenize")
def tokenize(req: TokenizeRequest) -> dict:
    try:
        rows = engine.tokenize(req.text, req.language)
    except EngineError as exc:
        raise _err(400, str(exc))
    if not rows:
        return {"tokens": [], "message": "No tokens returned."}
    return {"tokens": rows, "context_note": "Kokoro processes up to 510 phoneme tokens per chunk."}


# ---------------------------------------------------------------- generate

def _generate_sync(req: GenerateRequest) -> dict:
    """Run full synthesis in a worker thread; returns a history run payload."""
    chunks: list[np.ndarray] = []
    t0 = time.perf_counter()
    for chunk in engine.synthesize_chunks(req.text, req.voice, req.speed, req.device):
        chunks.append(chunk)
    if not chunks:
        raise EngineError("No audio was generated.")
    audio = np.concatenate(chunks)
    duration = len(audio) / config.SAMPLE_RATE
    elapsed = time.perf_counter() - t0
    stamp = time.strftime("%Y%m%d-%H%M%S")
    output = config.OUTPUT_DIR / f"kokoro-{stamp}-{time.time_ns() % 1000000:06d}.wav"
    sf.write(str(output), audio, config.SAMPLE_RATE, subtype="PCM_16")
    from backend import history

    run_id = history.save(req.text, req.voice, req.speed, req.device, output, duration)
    run = history.run_detail(run_id) or {}
    run["generation_time_s"] = round(elapsed, 2)
    run["characters"] = len(req.text.strip())
    return _run_payload(run)


@router.post("/generate")
async def generate(req: GenerateRequest) -> dict:
    try:
        return await asyncio.to_thread(_generate_sync, req)
    except EngineError as exc:
        raise _err(400, str(exc))
    except Exception as exc:  # noqa: BLE001
        log.exception("Generation failed")
        raise _err(500, f"Generation failed: {exc}")


_STREAM_SENTINEL = object()


def _next_or_sentinel(iterator) -> object:
    """Pull the next item from a blocking iterator; sentinel when exhausted.

    StopIteration must be caught inside the worker thread: it cannot be
    propagated through asyncio futures.
    """
    try:
        return next(iterator)
    except StopIteration:
        return _STREAM_SENTINEL


@router.post("/generate/stream")
async def generate_stream(req: GenerateRequest):
    """Stream synthesis as newline-delimited JSON events (chunked PCM16 audio)."""
    sample_rate = config.SAMPLE_RATE

    async def event_stream():
        chunks: list[np.ndarray] = []
        seq = 0
        try:
            iterator = engine.synthesize_chunks(req.text, req.voice, req.speed, req.device)
            while True:
                # Pull one chunk at a time in a worker thread.
                pulled = await asyncio.wait_for(
                    asyncio.to_thread(_next_or_sentinel, iterator), timeout=config.GENERATION_TIMEOUT_S
                )
                if pulled is _STREAM_SENTINEL:
                    break
                chunk = pulled
                seq += 1
                chunks.append(chunk)
                pcm16 = (np.clip(chunk, -1.0, 1.0) * 32767.0).astype("<i2").tobytes()
                yield (f'{{"type":"chunk","seq":{seq},"sample_rate":{sample_rate},'
                       f'"data":"{base64.b64encode(pcm16).decode("ascii")}"}}\n').encode()
            if not chunks:
                yield b'{"type":"error","message":"No audio was generated."}\n'
                return
            audio = np.concatenate(chunks)
            duration = len(audio) / sample_rate
            output = config.OUTPUT_DIR / f"kokoro-stream-{time.strftime('%Y%m%d-%H%M%S')}-{time.time_ns() % 1000000:06d}.wav"
            sf.write(str(output), audio, sample_rate, subtype="PCM_16")
            from backend import history

            run_id = history.save(req.text, req.voice, req.speed, req.device, output, duration)
            run = history.run_detail(run_id) or {}
            payload = _run_payload(run)
            import json

            yield (json.dumps({"type": "result", "run": payload}) + "\n").encode()
        except EngineError as exc:
            import json

            yield (json.dumps({"type": "error", "message": str(exc)}) + "\n").encode()
        except Exception as exc:  # noqa: BLE001
            log.exception("Streaming generation failed")
            import json

            yield (json.dumps({"type": "error", "message": f"Streaming failed: {exc}"}) + "\n").encode()

    return StreamingResponse(
        event_stream(),
        media_type="application/x-ndjson",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )


# ----------------------------------------------------------------- history

@router.get("/history")
def get_history(
    query: str = "",
    voice: str = "All voices",
    file_status: str = "Any file",
    sort: str = "Newest first",
) -> dict:
    from backend import history

    if file_status not in ("Any file", "Available audio", "Missing audio"):
        raise _err(400, "file_status must be one of Any file / Available audio / Missing audio")
    if sort not in ("Newest first", "Oldest first"):
        raise _err(400, "sort must be Newest first or Oldest first")
    return {"groups": history.groups(query, voice, file_status, sort)}


@router.get("/history/stats")
def get_history_stats() -> dict:
    from backend import history

    return history.stats()


@router.post("/history/lookup")
def lookup(req: LookupRequest) -> dict:
    from backend import history

    run = history.find_run(req.text, req.voice, req.speed, req.device)
    return {"run": _run_payload(run) if run else None}


@router.post("/history/import-legacy")
def import_legacy() -> dict:
    from backend import history

    return {"imported": history.import_legacy()}


@router.get("/history/group/{group_key}")
def get_group(group_key: str) -> dict:
    from backend import history

    runs = history.runs_for_group(group_key)
    if not runs:
        raise _err(404, "No runs found for this prompt group.")
    return {"runs": [_run_payload(r) for r in runs]}


@router.get("/history/{run_id}")
def get_run(run_id: int) -> dict:
    from backend import history

    run = history.run_detail(run_id)
    if not run:
        raise _err(404, "History item not found.")
    return _run_payload(run)


@router.get("/history/{run_id}/audio")
def get_audio(run_id: int, download: int = 0) -> FileResponse:
    from backend import history

    path = history.run_audio_path(run_id)
    if not path or not path.is_file():
        raise _err(404, "Audio file missing on disk.")
    return FileResponse(
        str(path),
        media_type="audio/wav",
        filename=path.name if download else None,
    )


@router.delete("/history/{run_id}")
def delete_run(run_id: int, file: int = 0) -> dict:
    from backend import history

    message = history.delete_run(run_id, delete_file=bool(file))
    if message is None:
        raise _err(404, "History item not found.")
    return {"message": message}
