"""Download Kokoro model weights and voice packs from Hugging Face.

Pulls only the files the app needs (config, weights, voice packs) from
https://huggingface.co/hexgrad/Kokoro-82M into a local ``model/`` directory.
Downloads resume automatically if interrupted.

Usage:
    python scripts/download_model.py [--model-dir model] [--repo-id hexgrad/Kokoro-82M]
"""

from __future__ import annotations

import argparse
import sys
from pathlib import Path

try:
    from huggingface_hub import snapshot_download
except ImportError:  # pragma: no cover
    print("huggingface-hub is not installed. Run: pip install huggingface-hub", file=sys.stderr)
    sys.exit(2)

DEFAULT_REPO = "hexgrad/Kokoro-82M"
ALLOW_PATTERNS = ["config.json", "kokoro-v1_0.pth", "voices/*.pt"]
REQUIRED_FILES = ["config.json", "kokoro-v1_0.pth"]


def human_size(num_bytes: int) -> str:
    value = float(num_bytes)
    for unit in ("B", "KB", "MB", "GB"):
        if value < 1024:
            return f"{value:.1f} {unit}"
        value /= 1024
    return f"{value:.1f} TB"


def main() -> int:
    parser = argparse.ArgumentParser(description="Download Kokoro model files from Hugging Face.")
    parser.add_argument("--model-dir", default="model", help="Destination directory (default: model)")
    parser.add_argument("--repo-id", default=DEFAULT_REPO, help="Source repository id")
    parser.add_argument("--force", action="store_true", help="Re-download even if files exist")
    args = parser.parse_args()

    root = Path(__file__).resolve().parent.parent
    model_dir = (root / args.model_dir).resolve()
    model_dir.mkdir(parents=True, exist_ok=True)

    config = model_dir / "config.json"
    weights = model_dir / "kokoro-v1_0.pth"
    voices = sorted((model_dir / "voices").glob("*.pt")) if (model_dir / "voices").is_dir() else []

    already_complete = config.is_file() and weights.is_file() and voices and not args.force
    if already_complete:
        print(f"Model already present in {model_dir}")
        print(f"  config: {config.name} ({human_size(config.stat().st_size)})")
        print(f"  weights: {weights.name} ({human_size(weights.stat().st_size)})")
        print(f"  voices: {len(voices)} voice packs")
        return 0

    print(f"Downloading {args.repo_id} -> {model_dir}")
    print("Files: " + ", ".join(ALLOW_PATTERNS))
    try:
        snapshot_download(
            repo_id=args.repo_id,
            local_dir=str(model_dir),
            allow_patterns=ALLOW_PATTERNS,
            max_workers=4,
        )
    except Exception as exc:  # noqa: BLE001 - report any download failure cleanly
        print(f"Download failed: {exc}", file=sys.stderr)
        print("Check your internet connection and re-run this script; it resumes where it stopped.", file=sys.stderr)
        return 1

    missing = [name for name in REQUIRED_FILES if not (model_dir / name).is_file()]
    if missing:
        print(f"Download incomplete, missing: {', '.join(missing)}", file=sys.stderr)
        return 1

    voices = sorted((model_dir / "voices").glob("*.pt"))
    print("Done.")
    print(f"  config: config.json ({human_size((model_dir / 'config.json').stat().st_size)})")
    print(f"  weights: kokoro-v1_0.pth ({human_size(weights.stat().st_size)})")
    print(f"  voices: {len(voices)} voice packs")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
