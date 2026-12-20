"""Central configuration: paths, ports and runtime limits.

All locations can be overridden with environment variables so the app can be
run from any working directory without editing code:

- KOKORO_MODEL_DIR  directory holding config.json / kokoro-v1_0.pth / voices/
- KOKORO_HOST       bind address (default 127.0.0.1)
- KOKORO_PORT       bind port (default 8000)
"""

from __future__ import annotations

import os
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

def _resolve_model_dir() -> Path:
    """Model directory: env override, then ``ROOT/model``, then files beside app.py."""
    env_dir = os.environ.get("KOKORO_MODEL_DIR")
    if env_dir:
        return Path(env_dir).expanduser().resolve()
    model_dir = ROOT / "model"
    if (model_dir / "config.json").is_file():
        return model_dir
    if (ROOT / "config.json").is_file():  # legacy layout: files next to app.py
        return ROOT
    return model_dir

MODEL_DIR = _resolve_model_dir()
MODEL_PATH = MODEL_DIR / "kokoro-v1_0.pth"
CONFIG_PATH = MODEL_DIR / "config.json"
VOICE_DIR = MODEL_DIR / "voices"
OUTPUT_DIR = Path(os.environ.get("KOKORO_OUTPUT_DIR", ROOT / "outputs")).resolve()
OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
HISTORY_DB = OUTPUT_DIR / "kokoro-history.sqlite3"

HOST = os.environ.get("KOKORO_HOST", "127.0.0.1")
PORT = int(os.environ.get("KOKORO_PORT", "8000"))

SAMPLE_RATE = 24000
MAX_TEXT_CHARS = 10000
GENERATION_TIMEOUT_S = 600

FRONTEND_DIST = ROOT / "frontend" / "dist"
