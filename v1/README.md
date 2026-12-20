# Kokoro TTS Studio

A fast, local text-to-speech studio for [Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M) — rebuilt on a clean React + FastAPI stack with a professional dark UI, real streaming playback, and a searchable generation history. 100% local inference: no cloud, no telemetry, no accounts.

## What's inside

- **React 19 + TypeScript + Vite + Tailwind CSS 4** frontend served by the backend — one process, one port
- **FastAPI** backend (`/backend`) with a documented REST API (interactive docs at `/docs`)
- **Kokoro-82M** synthesis engine with lazy model loading, device detection (CPU / CUDA) and a thread-safe pipeline cache
- **Generate tab** — full synthesis with a waveform player, download, duplicate-run detection ("reuse or regenerate?"), tokenization (graphemes + IPA) and pronunciation tips
- **Stream tab** — audio starts playing chunk-by-chunk *while it is still being generated* (gap-free WebAudio scheduling)
- **History tab** — every generation is recorded in SQLite: grouped by prompt, searchable, filterable by voice and file status, replayable, reloadable into the editor, deletable with or without its WAV file
- 54 voices across 9 languages, speed control, one-click sample prompts and 8 emotional prompt presets using Kokoro's stress syntax

## Requirements

- Python 3.10 – 3.12
- Node.js 20+ (with **pnpm** preferred; npm is used automatically if pnpm is not installed)
- ~350 MB free disk for model files
- No GPU required — runs on CPU; NVIDIA CUDA is used automatically when available

## Quick start

### Windows — API-only backend

```powershell
..\launch-v1-backend.bat
```

This uses the existing repository-root `..\.venv`, model files at the repository root, and writes v1 audio/history into `..\outputs\v1`. It does not create or move a venv, download another copy of the model, or build/open the React UI. The API is available at **http://127.0.0.1:8000**.

### React frontend

From the repository root, start the backend with `launch-v1-backend.bat`, then run:

```powershell
cd v1\frontend
pnpm install
pnpm dev
```

Vite serves **http://127.0.0.1:5173** and proxies API calls to port 8000. To serve a production build from the backend, run `pnpm build`; files remain in `v1/frontend/dist`.

## Manual setup

<details>
<summary>Step-by-step (click to expand)</summary>

```bash
# Install v1 backend dependencies into the existing root environment.
..\.venv\Scripts\python.exe -m pip install -r v1\requirements.txt

# Install and run the React dev server after starting the backend.
cd v1\frontend
pnpm install
pnpm dev
```

</details>

## Project layout

```
├── backend/            FastAPI app: engine, history store, REST routes
│   ├── api.py          REST endpoints (generate, stream, tokenize, history)
│   ├── engine.py       Kokoro engine: model, pipelines, devices
│   ├── history.py      SQLite history store (groups, search, stats)
│   ├── config.py       Paths, ports and limits (env-overridable)
│   └── main.py         App factory + static UI serving
├── frontend/           React 19 + TypeScript + Vite + Tailwind CSS 4
│   └── src/            App shell, tabs, waveform player, API client
├── scripts/
│   ├── download_model.py   Resumable HF model downloader
│   └── bootstrap.sh        Headless setup script
├── launch.bat          Windows one-click launcher
├── launch.sh           Linux/macOS one-click launcher
└── requirements.txt    Python dependencies (torch installed separately)
```

## API overview

Everything the UI does is available over REST — see `/docs` for the full interactive reference.

| Endpoint | Purpose |
| --- | --- |
| `GET /api/health` | Model state, device info, voice/language counts |
| `GET /api/samples` | Sample quotes and emotional prompts |
| `POST /api/tokenize` | Graphemes + IPA phoneme tokens for a text/language |
| `POST /api/generate` | Full synthesis → WAV file + history record |
| `POST /api/generate/stream` | NDJSON event stream: PCM16 chunks as they are produced |
| `GET /api/history` | Prompt groups with search / voice / file-status filters |
| `GET /api/history/{id}/audio` | Serve (or download) a generated WAV |
| `DELETE /api/history/{id}` | Delete an entry, with or without its audio file |

Configuration via environment variables: `KOKORO_HOST` (default `127.0.0.1`), `KOKORO_PORT` (default `8000`), `KOKORO_MODEL_DIR`, `KOKORO_OUTPUT_DIR`.

## Developing

```bash
# Backend with live logs
KOKORO_PORT=8000 .venv/bin/python -m backend

# Frontend dev server with hot reload (proxies /api to :8000)
cd frontend && pnpm dev
```

## Notes on hardware

- **CPU** — always available, comfortably real-time on any modern machine
- **NVIDIA GPU (CUDA)** — offered automatically when `torch.cuda.is_available()`; install `torch==2.7.1+cu118` from the [PyTorch index](https://download.pytorch.org/whl/cu118) instead of the CPU build
- **Intel iGPU (DirectML)** — not offered: Kokoro's fused LSTM operator fails in the DirectML runtime (upstream limitation)

## Sources & licenses

- Upstream inference library: https://github.com/hexgrad/kokoro
- Model weights and voice packs: https://huggingface.co/hexgrad/Kokoro-82M (Apache-2.0)
- This repository's own code: MIT-style, do what you like. Inspect upstream license files before redistributing model assets.
