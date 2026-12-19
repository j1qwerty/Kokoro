from pathlib import Path
import os
import random
import threading
import time

import gradio as gr
import numpy as np
import soundfile as sf
import torch
from kokoro import KModel, KPipeline

ROOT = Path(__file__).resolve().parent
MODEL_DIR = Path(os.environ.get("KOKORO_MODEL_DIR", ROOT))
if not (MODEL_DIR / "config.json").is_file() and (ROOT / "model" / "config.json").is_file():
    MODEL_DIR = ROOT / "model"
MODEL_PATH = MODEL_DIR / "kokoro-v1_0.pth"
CONFIG_PATH = MODEL_DIR / "config.json"
VOICE_DIR = MODEL_DIR / "voices"
OUTPUT_DIR = ROOT / "outputs"
OUTPUT_DIR.mkdir(exist_ok=True)

model = KModel(
    repo_id="hexgrad/Kokoro-82M",
    config=str(CONFIG_PATH),
    model=str(MODEL_PATH),
).to("cpu").eval()
MODEL_LOCK = threading.RLock()

HARDWARE = ["CPU"]
if torch.cuda.is_available():
    HARDWARE.append("NVIDIA GPU (CUDA)")

LANGUAGES = {
    "US English": "a", "UK English": "b", "Spanish": "e", "French": "f",
    "Hindi": "h", "Italian": "i", "Brazilian Portuguese": "p",
    "Japanese": "j", "Mandarin Chinese": "z",
}
VOICE_NAMES = sorted(p.stem for p in VOICE_DIR.glob("*.pt"))
PIPELINES = {}
SAMPLE_RATE = 24000
QUOTES = [
    "So we beat on, boats against the current, borne back ceaselessly into the past.",
    "It is a truth universally acknowledged, that a single man in possession of a good fortune, must be in want of a wife.",
    "There is no charm equal to tenderness of heart.",
    "I am no bird; and no net ensnares me: I am a free human being with an independent will.",
]
GATSBY = "In my younger and more vulnerable years my father gave me some advice that I've been turning over in my mind ever since."
FRANKENSTEIN = "I ought to be thy Adam, but I am rather the fallen angel, whom thou drivest from joy for no misdeed."


def device_for(hardware):
    if hardware == "NVIDIA GPU (CUDA)":
        if not torch.cuda.is_available():
            raise gr.Error("CUDA is unavailable in this environment. Start using the CUDA launch option.")
        return torch.device("cuda")
    if hardware == "Intel iGPU (DirectML)":
        raise gr.Error("Intel DirectML does not support Kokoro's fused LSTM operation in the tested runtime. Use CPU or NVIDIA CUDA.")
    return torch.device("cpu")


def move_model(device, hardware):
    model.to(device).eval()


def get_pipeline(code, with_model=True):
    key = (code, with_model)
    if key not in PIPELINES:
        PIPELINES[key] = KPipeline(lang_code=code, model=model if with_model else False, device="cpu")
    return PIPELINES[key]


def set_voices(language):
    code = LANGUAGES[language]
    voices = [name for name in VOICE_NAMES if name.startswith(code)]
    return gr.update(choices=voices, value=voices[0] if voices else None)


def synth_chunks(text, voice, speed, hardware):
    if not text or not text.strip():
        raise gr.Error("Enter text to generate speech.")
    voice_file = VOICE_DIR / f"{voice}.pt"
    if not voice_file.exists():
        raise gr.Error(f"Missing voice file: {voice_file}")
    device = device_for(hardware)
    with MODEL_LOCK:
        move_model(device, hardware)
        pipeline = get_pipeline(voice[0])
        for _, _, audio in pipeline(text.strip(), voice=str(voice_file), speed=speed):
            if audio is not None:
                yield audio.detach().cpu().numpy()


def generate(text, voice, speed, hardware):
    chunks = list(synth_chunks(text, voice, speed, hardware))
    if not chunks:
        raise gr.Error("No audio was generated.")
    audio = np.concatenate(chunks)
    output = OUTPUT_DIR / f"kokoro-{time.strftime('%Y%m%d-%H%M%S')}.wav"
    sf.write(output, audio, SAMPLE_RATE)
    return str(output), f"Generated {len(text.strip())} characters with {voice} on {hardware}. Saved to {output.name}."


def stream_generate(text, voice, speed, hardware):
    chunks = []
    for chunk in synth_chunks(text, voice, speed, hardware):
        chunks.append(chunk)
        yield SAMPLE_RATE, np.concatenate(chunks)
    if chunks:
        output = OUTPUT_DIR / f"kokoro-stream-{time.strftime('%Y%m%d-%H%M%S')}.wav"
        sf.write(output, np.concatenate(chunks), SAMPLE_RATE)


def tokenize(text, voice):
    if not text or not text.strip():
        raise gr.Error("Enter text to tokenize.")
    pipeline = get_pipeline(voice[0], with_model=False)
    rows = []
    for graphemes, phonemes, _ in pipeline(text.strip()):
        rows.append(f"Text: {graphemes}\nIPA:  {phonemes}")
    return "\n\n".join(rows) or "No tokens returned."


CSS = """
.gradio-container {max-width: 1500px !important; background: #101012 !important; color: #f2f2f3 !important}
#hero {background:#262629;border:1px solid #39393d;border-radius:8px;padding:8px 18px;margin-bottom:14px}
#hero a {color:#fff}
#generate, #stream {background:#f4510b !important;color:white !important;border:0}
#stop {background:#bd161b !important;color:white !important;border:0}
#sample-row button {font-weight:600}
"""

with gr.Blocks(title="Kokoro TTS · Local") as demo:
    gr.Markdown("**Kokoro is an open-weight TTS model with 82 million parameters.**\n\nThis local demo runs the downloaded checkpoint on your computer.", elem_id="hero")
    with gr.Row(equal_height=True):
        with gr.Column(scale=1):
            gr.Markdown("### Input Text\nUp to ~500 characters per Generate, or 5000 characters per Stream")
            text = gr.Textbox(label="", lines=3, max_lines=8, placeholder="Type or paste text to speak…", show_label=False)
            with gr.Row():
                with gr.Column():
                    gr.Markdown("### Voice\nVoice availability varies by language")
                    language = gr.Dropdown(list(LANGUAGES), value="US English", label="Language")
                    voice = gr.Dropdown([v for v in VOICE_NAMES if v.startswith("a")], value="af_heart", label="Voice")
                with gr.Column():
                    gr.Markdown("### Hardware\nChoose an installed local processor")
                    hardware = gr.Dropdown(HARDWARE, value=HARDWARE[0], label="Hardware")
                    gr.Markdown("Intel Iris Xe DirectML was tested, but Kokoro's fused LSTM operator is unsupported by that backend on this machine.")
            speed = gr.Slider(0.5, 2.0, value=1, step=0.05, label="Speed")
            gr.Button("🎲  Random Quote 💬").click(lambda: random.choice(QUOTES), outputs=text)
            with gr.Row(elem_id="sample-row"):
                gr.Button("🚣  Gatsby 📕").click(lambda: GATSBY, outputs=text)
                gr.Button("👻  Frankenstein 📗").click(lambda: FRANKENSTEIN, outputs=text)
        with gr.Column(scale=1):
            with gr.Tabs():
                with gr.Tab("Generate"):
                    output_audio = gr.Audio(label="♫  Output Audio", type="filepath")
                    generate_button = gr.Button("Generate", variant="primary", elem_id="generate")
                    status = gr.Markdown()
                    with gr.Accordion("Output Tokens", open=True):
                        gr.Markdown("Tokens and phonemes used by Kokoro (context limit is 510 phoneme tokens per chunk).")
                        token_output = gr.Textbox(label="", lines=4, show_label=False, interactive=False)
                        tokenize_button = gr.Button("Tokenize")
                    gr.Markdown("💡 Customize pronunciation with Markdown link syntax and /slashes/ like `[Kokoro](/kˈOkəɹO/)`\n\n💬 To adjust intonation, try punctuation `;:,.!?—…\"()“”` or stress `ˈ` and `ˌ`\n\n⬇️ Lower stress `[1 level](-1)` or `[2 levels](-2)`\n\n⬆️ Raise stress 1 level `[or](+2)` 2 levels (only works on less stressed, usually short words)")
                with gr.Tab("Stream"):
                    stream_audio = gr.Audio(label="♫  Output Audio Stream", streaming=True, autoplay=True)
                    with gr.Row():
                        stream_button = gr.Button("Stream", variant="primary", elem_id="stream")
                        stop_button = gr.Button("Stop", elem_id="stop")
                    gr.Markdown("⚠️ Streaming plays generated chunks as they arrive.\n\n✂️ Long streams are best kept below 5000 characters.")
    language.change(set_voices, inputs=language, outputs=voice)
    generate_button.click(generate, inputs=[text, voice, speed, hardware], outputs=[output_audio, status])
    tokenize_button.click(tokenize, inputs=[text, voice], outputs=token_output)
    stream_event = stream_button.click(stream_generate, inputs=[text, voice, speed, hardware], outputs=stream_audio)
    stop_button.click(fn=None, cancels=[stream_event])

if __name__ == "__main__":
    demo.queue().launch(
        server_name="127.0.0.1",
        server_port=7860,
        inbrowser=True,
        share=False,
        theme=gr.themes.Soft(primary_hue="orange", neutral_hue="zinc"),
        css=CSS,
    )
