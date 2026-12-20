# Kokoro TTS — Local UI

A local Gradio interface for Kokoro-82M v1.0 with Generate and Stream modes, language and voice selection, speed control, tokenization, pronunciation tips, eight emotional sample prompts, and persistent generation history.

## Source repositories

- Upstream inference library: https://github.com/hexgrad/kokoro
- Model weights and voice packs: https://huggingface.co/hexgrad/Kokoro-82M

Clone model files (including Git LFS weights) into `model/`:

```powershell
git clone https://huggingface.co/hexgrad/Kokoro-82M model
```

For this working folder, the downloaded Hugging Face model files currently sit beside `app.py`. A fresh GitHub checkout can use the `model/` subfolder as above. Large model files, voice packs, environments, and generated audio are excluded from Git.

## Install and run

Python 3.12 is used on Windows. Create the isolated environment, install app dependencies, and install PyTorch 2.7.1 with CUDA 11.8 support:

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m pip install torch==2.7.1+cu118 --index-url https://download.pytorch.org/whl/cu118
.\launch.bat
```

The same CUDA-enabled PyTorch build also runs on CPU. For a CPU-only install, use `torch==2.7.1+cpu --index-url https://download.pytorch.org/whl/cpu` instead. In the UI, choose CPU or NVIDIA GPU (CUDA). Open http://127.0.0.1:7860.

This PC's dedicated GPU is an NVIDIA GTX 1650 with 4 GB VRAM. CUDA 11.8 works with its existing driver; no driver update is required. Intel Iris Xe was tested using DirectML, but Kokoro synthesis fails at `aten::_thnn_fused_lstm_cell` in the DirectML runtime. The UI does not offer it as a working choice. CPU remains the fallback.

## Samples and history

The eight emotional examples are available as one-click buttons in the Generate tab. History is stored in `outputs/kokoro-history.sqlite3`, alongside generated WAV files. Runs with identical prompt text are grouped; each run records its date and time, voice, speed, hardware choice, and file path. The History tab supports text/voice search, loading a past prompt and its settings into the editor, and deleting a history record with or without its audio file. Missing audio files are marked when the history is refreshed or a run is selected. Before a matching text/voice/speed/device run, Generate shows the existing audio and asks whether to reuse it or generate another copy.

## Licenses

Kokoro model weights use Apache-2.0. The app depends on the separate upstream repositories linked above; inspect their license files before redistribution.

