#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
export KOKORO_MODEL_DIR="$ROOT"
export KOKORO_OUTPUT_DIR="$ROOT/outputs/v1"
exec "$ROOT/.venv/bin/python" -m backend
