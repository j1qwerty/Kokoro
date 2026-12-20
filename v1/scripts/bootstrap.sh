#!/usr/bin/env bash
# Bootstrap: install Python deps + download Kokoro model files.
# Safe to re-run; pip resumes from cache and HF download resumes.
set -e
cd /home/z/my-project/kokoro
export PIP_CACHE_DIR=/home/z/my-project/.pip-cache
mkdir -p "$PIP_CACHE_DIR"
echo "=== [1/3] torch (CPU) ==="
.venv/bin/pip install --upgrade pip wheel -q
.venv/bin/pip install torch --index-url https://download.pytorch.org/whl/cpu
echo "=== [2/3] requirements ==="
.venv/bin/pip install -r requirements.txt
echo "=== [3/3] model download ==="
.venv/bin/python scripts/download_model.py
echo "=== BOOTSTRAP DONE ==="
