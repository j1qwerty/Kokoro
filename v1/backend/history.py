"""SQLite-backed generation history with groups, search, filters and stats."""

from __future__ import annotations

import hashlib
import sqlite3
import threading
from contextlib import contextmanager
from datetime import datetime
from pathlib import Path
from typing import Iterator, Optional

from backend import config

_SCHEMA = """
CREATE TABLE IF NOT EXISTS generations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    prompt_key TEXT NOT NULL,
    prompt TEXT NOT NULL,
    voice TEXT NOT NULL,
    speed REAL NOT NULL,
    device TEXT NOT NULL,
    file_path TEXT NOT NULL,
    duration_s REAL NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_generations_prompt_key ON generations(prompt_key);
CREATE INDEX IF NOT EXISTS idx_generations_created_at ON generations(created_at);
CREATE TABLE IF NOT EXISTS hidden_files (file_path TEXT PRIMARY KEY);
CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
"""

_WRITE_LOCK = threading.Lock()


def _connect() -> sqlite3.Connection:
    conn = sqlite3.connect(config.HISTORY_DB, timeout=30)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode=WAL")
    return conn


@contextmanager
def _conn() -> Iterator[sqlite3.Connection]:
    conn = _connect()
    try:
        yield conn
        conn.commit()
    finally:
        conn.close()


def init() -> None:
    with _conn() as conn, _WRITE_LOCK:
        conn.executescript(_SCHEMA)
        cols = {row["name"] for row in conn.execute("PRAGMA table_info(generations)")}
        if "duration_s" not in cols:  # migrate a database created by the old app
            conn.execute("ALTER TABLE generations ADD COLUMN duration_s REAL NOT NULL DEFAULT 0")


def prompt_key(text: str) -> str:
    return hashlib.sha256(text.strip().encode("utf-8")).hexdigest()


def save(prompt: str, voice: str, speed: float, device: str, file_path: Path, duration_s: float) -> int:
    with _conn() as conn, _WRITE_LOCK:
        cur = conn.execute(
            """INSERT INTO generations(prompt_key,prompt,voice,speed,device,file_path,duration_s,created_at)
               VALUES(?,?,?,?,?,?,?,?)""",
            (
                prompt_key(prompt),
                prompt.strip(),
                voice,
                float(speed),
                device,
                str(file_path),
                float(duration_s),
                datetime.now().astimezone().isoformat(timespec="seconds"),
            ),
        )
        return int(cur.lastrowid)


def find_run(prompt: str, voice: str, speed: float, device: str) -> Optional[dict]:
    """Most recent run matching exact prompt/voice/speed/device, if any."""
    with _conn() as conn:
        row = conn.execute(
            """SELECT * FROM generations
               WHERE prompt_key=? AND voice=? AND speed=? AND device=?
               ORDER BY created_at DESC, id DESC LIMIT 1""",
            (prompt_key(prompt), voice, float(speed), device),
        ).fetchone()
    return dict(row) if row else None


def _row_to_run(row: sqlite3.Row) -> dict:
    path = Path(row["file_path"])
    return {
        "id": row["id"],
        "prompt_key": row["prompt_key"],
        "prompt": row["prompt"],
        "voice": row["voice"],
        "speed": row["speed"],
        "device": row["device"],
        "file_path": row["file_path"],
        "filename": path.name,
        "available": path.is_file(),
        "duration_s": row["duration_s"] or 0.0,
        "size_bytes": path.stat().st_size if path.is_file() else 0,
        "created_at": row["created_at"],
    }


def run_detail(run_id: int) -> Optional[dict]:
    with _conn() as conn:
        row = conn.execute("SELECT * FROM generations WHERE id=?", (int(run_id),)).fetchone()
    return _row_to_run(row) if row else None


def run_audio_path(run_id: int) -> Optional[Path]:
    run = run_detail(run_id)
    if run and Path(run["file_path"]).is_file():
        return Path(run["file_path"])
    return None


def runs_for_group(group_key: str) -> list[dict]:
    with _conn() as conn:
        rows = conn.execute(
            "SELECT * FROM generations WHERE prompt_key=? ORDER BY created_at DESC, id DESC", (group_key,)
        ).fetchall()
    return [_row_to_run(r) for r in rows]


def groups(query: str = "", voice: str = "All voices", file_status: str = "Any file",
           sort: str = "Newest first", limit: int = 500) -> list[dict]:
    """Group runs by prompt text; supports search, voice and file-status filters."""
    q = (query or "").casefold().strip()
    with _conn() as conn:
        rows = conn.execute(
            """SELECT * FROM generations ORDER BY created_at DESC, id DESC LIMIT ?""", (int(limit * 8),)
        ).fetchall()
    buckets: dict[str, list[sqlite3.Row]] = {}
    for row in rows:
        buckets.setdefault(row["prompt_key"], []).append(row)

    results: list[dict] = []
    for key, group_rows in buckets.items():
        voices = sorted({r["voice"] for r in group_rows})
        available = any(Path(r["file_path"]).is_file() for r in group_rows)
        missing = any(not Path(r["file_path"]).is_file() for r in group_rows)
        if q and q not in (group_rows[0]["prompt"] + " " + " ".join(voices)).casefold():
            continue
        if voice != "All voices" and voice not in voices:
            continue
        if file_status == "Available audio" and not available:
            continue
        if file_status == "Missing audio" and not missing:
            continue
        results.append({
            "prompt_key": key,
            "prompt": group_rows[0]["prompt"],
            "runs": len(group_rows),
            "voices": voices,
            "first_at": min(r["created_at"] for r in group_rows),
            "last_at": max(r["created_at"] for r in group_rows),
            "files_available": available,
            "files_missing": missing,
            "latest_id": group_rows[0]["id"],
        })
    results.sort(key=lambda g: g["last_at"], reverse=(sort != "Oldest first"))
    return results[:limit]


def delete_run(run_id: int, delete_file: bool) -> Optional[str]:
    """Delete a history entry, optionally its audio file. Returns a status message."""
    with _conn() as conn, _WRITE_LOCK:
        row = conn.execute("SELECT * FROM generations WHERE id=?", (int(run_id),)).fetchone()
        if not row:
            return None
        path = Path(row["file_path"])
        if delete_file:
            if path.is_file():
                path.unlink()
        else:
            # Keep the file but remember it is intentionally orphaned.
            conn.execute("INSERT OR IGNORE INTO hidden_files(file_path) VALUES(?)", (str(path),))
        conn.execute("DELETE FROM generations WHERE id=?", (int(run_id),))
        if delete_file and not path.is_file():
            return "History entry deleted; audio file was already gone."
    return ("History entry and audio file deleted." if delete_file else "History entry deleted; audio file kept.")


def import_legacy() -> int:
    """Register WAV files produced before history tracking; returns import count."""
    if not config.OUTPUT_DIR.is_dir():
        return 0
    with _conn() as conn, _WRITE_LOCK:
        recorded = {r[0] for r in conn.execute("SELECT file_path FROM generations")}
        hidden = {r[0] for r in conn.execute("SELECT file_path FROM hidden_files")}
        imported = 0
        for path in config.OUTPUT_DIR.glob("*.wav"):
            if str(path) in recorded or str(path) in hidden:
                continue
            prompt = f"Legacy audio file: {path.name} (original text and voice metadata unavailable)"
            created = datetime.fromtimestamp(path.stat().st_mtime).astimezone().isoformat(timespec="seconds")
            try:
                import soundfile as sf  # noqa: PLC0415

                info = sf.info(str(path))
                duration = info.frames / info.samplerate
            except Exception:  # noqa: BLE001
                duration = 0.0
            conn.execute(
                """INSERT INTO generations(prompt_key,prompt,voice,speed,device,file_path,duration_s,created_at)
                   VALUES(?,?,?,?,?,?,?,?)""",
                (prompt_key(prompt), prompt, "Unknown", 1.0, "Unknown", str(path), duration, created),
            )
            imported += 1
    return imported


def stats() -> dict:
    with _conn() as conn:
        row = conn.execute(
            """SELECT COUNT(*) AS total, COUNT(DISTINCT prompt_key) AS prompts,
                      COALESCE(SUM(duration_s),0) AS seconds, COALESCE(AVG(duration_s),0) AS avg_s
               FROM generations"""
        ).fetchone()
        voices = conn.execute("SELECT COUNT(DISTINCT voice) FROM generations").fetchone()[0]
    return {
        "generations": row["total"],
        "unique_prompts": row["prompts"],
        "voices_used": voices,
        "total_duration_s": round(row["seconds"] or 0, 1),
        "avg_duration_s": round(row["avg_s"] or 0, 1),
    }
