# Kokoro TTS — Local UI

A local Gradio interface for Kokoro-82M v1.0, using the Hugging Face checkpoint and voice packs. The Python environment, model weights, voice packs, and generated audio stay out of Git.

## Source repositories

- Inference library and code: https://github.com/hexgrad/kokoro
- Model repository: https://huggingface.co/hexgrad/Kokoro-82M

Clone model files (including Git LFS weights) with:

```powershell
git clone https://huggingface.co/hexgrad/Kokoro-82M
```

The model repository contains `config.json`, `kokoro-v1_0.pth`, and the `voices/` folder used by this UI.

## Run this local checkout

This checkout keeps the model files beside `app.py`:

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\launch.bat
```

Then open http://127.0.0.1:7860.

The Hardware selector offers CPU, Intel integrated graphics (DirectML), and NVIDIA CUDA when their runtimes are installed. This PC has Intel Iris Xe and NVIDIA GTX 1650 4 GB. CPU is the dependable fallback.

The model weights are Apache-2.0 licensed. See the linked Hugging Face model card for details.
