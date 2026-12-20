"""Kokoro synthesis engine: lazy model loading, pipeline cache, thread safety."""

from __future__ import annotations

import logging
import threading
import time
from dataclasses import dataclass
from pathlib import Path
from typing import Iterator, Optional

import numpy as np
import torch

from backend import config

log = logging.getLogger(__name__)

LANGUAGES: dict[str, str] = {
    "US English": "a",
    "UK English": "b",
    "Spanish": "e",
    "French": "f",
    "Hindi": "h",
    "Italian": "i",
    "Brazilian Portuguese": "p",
    "Japanese": "j",
    "Mandarin Chinese": "z",
}

QUOTES = [
    "So we beat on, boats against the current, borne back ceaselessly into the past.",
    "It is a truth universally acknowledged, that a single man in possession of a good fortune, must be in want of a wife.",
    "There is no charm equal to tenderness of heart.",
    "I am no bird; and no net ensnares me: I am a free human being with an independent will.",
]
GATSBY = "In my younger and more vulnerable years my father gave me some advice that I've been turning over in my mind ever since."
FRANKENSTEIN = "I ought to be thy Adam, but I am rather the fallen angel, whom thou drivest from joy for no misdeed."

EMOTIONAL_PROMPTS: dict[str, str] = {
    "01 | Relief masked as annoyance": "Oh—I [thought](+2) you'd left! You [scared](-1) me for a second… honestly. I kept telling myself, \u201cYou're probably fine,\u201d but I was still pacing around like an idiot. And then you [walked](+2) in—all casual, like [nothing](+2) happened. I don't know whether to laugh or be annoyed with you. [Come](+2) here. I'm just [glad](+2) you're back.",
    "02 | Anxious relief + guilt": "Oh god—you're [okay](+2). I'm— sorry. I didn't mean to [snap](-1). I just… I really thought something [happened](+2) to you, and I couldn't— I couldn't sit [still](-2). Don't do that again. [Please](+2). I don't think I could [take](-1) it.",
    "03 | Suppressed anger melting into tenderness": "You know I was about to [call](-1) the police, right? No— [don't](+2). Don't explain. Just… [come](+2) here. God, you're [cold](-2). Why are you so [cold](-1)?",
    "04 | Jealousy disguised as teasing": "Oh, so you were with [them](-1) the whole time? Hm. No, it's [fine](+1). I'm fine. I just— you could've [texted](+2). That's all. That's [all](-1) I'm saying.",
    "05 | Exhausted tenderness, quiet fear": "I've been up since [four](+1). I kept checking the [window](-1). You probably think that's [pathetic](-1). I don't [care](+1). Sit down—you look [exhausted](-2). I'll make [tea](+1).",
    "06 | Playful suspicion / mock interrogation": "[Where](-1) were you? And don't say \u201cout.\u201d I know all your [tells](-1). You're doing the [thing](-1) with your eyebrow. [Don't](+1)— don't you dare [smile](+2) at me.",
    "07 | राहत + नाराज़गी (Relief masked as annoyance)": "अरे—मुझे [लगा](+2) तुम चले गए! तुमने मुझे एक पल के लिए [डरा](-1) दिया… सच में। मैं खुद से कह रहा था, \u201cवो ठीक होगा,\u201d पर मैं यहाँ पागलों की तरह चक्कर काट रहा था। और फिर तुम [आ](+2) गए—बिल्कुल सहज, जैसे कुछ हुआ ही नहीं। समझ नहीं आ रहा—हँसूँ या नाराज़ होऊँ। [इधर](+2) आओ। बस… अच्छा लगा कि तुम [वापस](+2) आ गए।",
    "08 | डर + दबा हुआ गुस्सा (Fear + suppressed anger)": "तुम्हें पता है मैं कितना [डर](+2) गया था? मैं— नहीं, अभी कुछ [मत](-1) बोलो। बस… [यहाँ](+2) आओ। तुम्हारे हाथ [ठंडे](-2) क्यों हैं? तुम बाहर [कब](-1) से हो?",
}


class EngineError(Exception):
    """User-facing engine failure."""


@dataclass
class VoiceInfo:
    name: str
    language: str


@dataclass
class SynthesisResult:
    audio: np.ndarray
    duration_s: float


class KokoroEngine:
    """Owns the Kokoro model and pipelines. Thread-safe via a single lock."""

    def __init__(self) -> None:
        self._model = None
        self._pipelines: dict[str, object] = {}
        self._lock = threading.RLock()
        self._state = "uninitialized"  # uninitialized -> loading -> ready | error
        self._state_message = ""
        self._load_thread: Optional[threading.Thread] = None
        self._kmodel_cls = None
        self._kpipeline_cls = None

    # ---------------------------------------------------------------- state

    @property
    def state(self) -> str:
        return self._state

    @property
    def state_message(self) -> str:
        return self._state_message

    def start_background_load(self) -> None:
        """Kick off model loading once at startup so first request is fast."""
        if self._load_thread is not None:
            return
        self._state = "loading"
        self._load_thread = threading.Thread(target=self._load_model, name="kokoro-load", daemon=True)
        self._load_thread.start()

    def _load_model(self) -> None:
        try:
            self._import_kokoro()
            with self._lock:
                self._model = self._kmodel_cls(
                    repo_id="hexgrad/Kokoro-82M",
                    config=str(config.CONFIG_PATH),
                    model=str(config.MODEL_PATH),
                ).to("cpu").eval()
            self._state = "ready"
            self._state_message = ""
            log.info("Kokoro model loaded from %s", config.MODEL_DIR)
        except Exception as exc:  # noqa: BLE001
            self._state = "error"
            self._state_message = str(exc)
            log.exception("Model load failed")

    def _import_kokoro(self) -> None:
        if self._kmodel_cls is not None:
            return
        from kokoro import KModel, KPipeline  # noqa: PLC0415 - heavy import, deferred

        self._kmodel_cls, self._kpipeline_cls = KModel, KPipeline

    def ensure_ready(self) -> None:
        """Block until the model is available; load on demand if needed."""
        if self._state == "ready":
            return
        if self._state == "error":
            raise EngineError(f"Model failed to load: {self._state_message}")
        with self._lock:
            if self._model is None:
                # No background load started or still unfinished; load now.
                if self._load_thread is None:
                    self._load_thread = threading.Thread(target=self._load_model, daemon=True)
                    self._state = "loading"
                    self._load_thread.start()
                self._load_thread.join(timeout=config.GENERATION_TIMEOUT_S)
        if self._model is None or self._state != "ready":
            raise EngineError(f"Model not available ({self._state}): {self._state_message}")

    # ---------------------------------------------------------------- info

    @staticmethod
    def cuda_available() -> bool:
        try:
            return torch.cuda.is_available()
        except Exception:  # noqa: BLE001
            return False

    @staticmethod
    def devices() -> list[str]:
        devices = ["cpu"]
        if KokoroEngine.cuda_available():
            devices.append("cuda")
        return devices

    @staticmethod
    def voice_names() -> list[str]:
        if not config.VOICE_DIR.is_dir():
            return []
        return sorted(p.stem for p in config.VOICE_DIR.glob("*.pt"))

    @classmethod
    def voices(cls) -> list[VoiceInfo]:
        return [VoiceInfo(name=v, language=LANGUAGES_REV.get(v[0], "?")) for v in cls.voice_names()]

    @staticmethod
    def voices_for_language(language: str) -> list[str]:
        code = LANGUAGES.get(language)
        if not code:
            return []
        return [v for v in KokoroEngine.voice_names() if v.startswith(code)]

    @staticmethod
    def model_ready_files() -> bool:
        return config.CONFIG_PATH.is_file() and config.MODEL_PATH.is_file()

    # ---------------------------------------------------------------- synth

    def _pipeline(self, lang_code: str, with_model: bool = True):
        key = f"{lang_code}:{with_model}"
        if key not in self._pipelines:
            self._import_kokoro()
            self._pipelines[key] = self._kpipeline_cls(
                lang_code=lang_code,
                model=self._model if with_model else False,
                device="cpu",
            )
        return self._pipelines[key]

    def _resolve_voice_file(self, voice: str) -> Path:
        if not voice or not voice.strip():
            raise EngineError("No voice selected.")
        voice_file = config.VOICE_DIR / f"{voice.strip()}.pt"
        if not voice_file.is_file():
            raise EngineError(f"Missing voice file: {voice_file.name}. Re-run scripts/download_model.py.")
        return voice_file

    def synthesize_chunks(self, text: str, voice: str, speed: float, device: str) -> Iterator[np.ndarray]:
        """Yield audio chunks (float32 numpy arrays at 24 kHz) as they are produced."""
        text = (text or "").strip()
        if not text:
            raise EngineError("Enter text to generate speech.")
        if len(text) > config.MAX_TEXT_CHARS:
            raise EngineError(f"Text is too long: {len(text)} characters (max {config.MAX_TEXT_CHARS}).")
        voice_file = self._resolve_voice_file(voice)
        if device not in self.devices():
            raise EngineError(f"Unknown device '{device}'. Available: {', '.join(self.devices())}.")
        if device == "cuda" and not self.cuda_available():
            raise EngineError("CUDA is unavailable in this environment.")

        self.ensure_ready()
        torch_device = torch.device("cuda" if device == "cuda" else "cpu")
        with self._lock:
            if str(next(self._model.parameters()).device) != str(torch_device):  # type: ignore[union-attr]
                self._model.to(torch_device).eval()  # type: ignore[union-attr]
            pipeline = self._pipeline(voice[0])
            t0 = time.perf_counter()
            for _, _, audio in pipeline(text, voice=str(voice_file), speed=float(speed)):
                if audio is not None:
                    chunk = audio.detach().cpu().numpy()
                    log.debug("chunk in %.2fs", time.perf_counter() - t0)
                    yield chunk
                    t0 = time.perf_counter()

    def tokenize(self, text: str, language: str) -> list[dict[str, str]]:
        text = (text or "").strip()
        if not text:
            raise EngineError("Enter text to tokenize.")
        code = LANGUAGES.get(language)
        if not code:
            raise EngineError(f"Unknown language '{language}'.")
        # Tokenization does not need the model weights.
        self._import_kokoro()
        pipeline = self._pipeline(code, with_model=False)
        rows: list[dict[str, str]] = []
        for graphemes, phonemes, _ in pipeline(text):
            rows.append({"text": str(graphemes), "phonemes": str(phonemes)})
        return rows


LANGUAGES_REV = {code: name for name, code in LANGUAGES.items()}

engine = KokoroEngine()
