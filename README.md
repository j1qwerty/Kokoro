# Kokoro TTS local apps

This checkout keeps two versions of the local Kokoro app. Both use the existing root `.venv` and the model files beside this README; the virtual environment and model are shared, not copied into version folders.

- **v0:** Original Gradio app. Run `launch.bat`; it opens `http://127.0.0.1:7860`. See [v0/README.md](v0/README.md).
- **v1:** React + FastAPI app. From `v1/frontend`, run `pnpm dev` for both servers, or `pnpm start` to build and run a production preview. Its generated files and SQLite history are isolated in `outputs/v1/`. See [v1/README.md](v1/README.md).

The React dependencies live under `v1/frontend` and are installed with `pnpm install`. The frontend can be built and served by the v1 backend when you are ready to try the UI.

Model source: [hexgrad/Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M). Inference source: [hexgrad/kokoro](https://github.com/hexgrad/kokoro).
