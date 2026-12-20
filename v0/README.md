# Kokoro TTS — v0 Gradio UI

This is the original local Gradio app. Its Python environment stays at the repository root in `..\.venv`; model files and generated v0 audio stay at the repository root as well.

From the repository root, run:

```powershell
.\launch.bat
```

Or from this directory run `..\launch.bat`. The launcher starts `v0\app.py` with the shared root venv. The UI opens at `http://127.0.0.1:7860`.

The shared model assets are `..\config.json`, `..\kokoro-v1_0.pth`, and `..\voices\`. Generated audio and the v0 history database are in `..\outputs\`.
