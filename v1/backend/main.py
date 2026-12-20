"""Application entry point: python -m backend

Serves the REST API and, when the React build exists, the web UI itself.
"""

from __future__ import annotations

import logging
import threading
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from backend import __version__, config, history
from backend.api import router
from backend.engine import engine

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s %(message)s")
log = logging.getLogger("kokoro")


@asynccontextmanager
async def lifespan(app: FastAPI):
    history.init()
    threading.Thread(target=history.import_legacy, name="legacy-import", daemon=True).start()
    if config.MODEL_PATH.is_file() and config.CONFIG_PATH.is_file():
        engine.start_background_load()
    else:
        log.warning(
            "Model files not found in %s. Run scripts/download_model.py, then restart.",
            config.MODEL_DIR,
        )
    yield


def create_app() -> FastAPI:
    app = FastAPI(
        title="Kokoro TTS Studio API",
        version=__version__,
        description="Local text-to-speech studio powered by Kokoro-82M.",
        lifespan=lifespan,
    )
    app.add_middleware(
        CORSMiddleware,
        allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
        allow_methods=["*"],
        allow_headers=["*"],
    )
    app.include_router(router)

    @app.get("/api/openapi.json", include_in_schema=False)
    async def noop():  # FastAPI already serves this; placeholder keeps route order stable.
        return {"ok": True}

    if config.FRONTEND_DIST.is_dir():
        app.mount("/", StaticFiles(directory=str(config.FRONTEND_DIST), html=True), name="frontend")
        log.info("Serving web UI from %s", config.FRONTEND_DIST)
    else:
        log.info(
            "No web UI build found at %s (API-only mode). Build it with: cd frontend && pnpm install && pnpm build",
            config.FRONTEND_DIST,
        )
    return app


app = create_app()


def main() -> None:
    import uvicorn

    uvicorn.run(
        "backend.main:app",
        host=config.HOST,
        port=config.PORT,
        log_level="info",
    )


if __name__ == "__main__":
    main()
