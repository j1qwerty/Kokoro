from pathlib import Path
import os
import random
import sqlite3
import threading
import time
import hashlib
from datetime import datetime

import gradio as gr
import numpy as np
import soundfile as sf
import torch
from kokoro import KModel, KPipeline

APP_DIR = Path(__file__).resolve().parent
# Version folders share the repository-root model assets, outputs, and venv.
ROOT = APP_DIR.parent if APP_DIR.name.casefold() == "v0" else APP_DIR
MODEL_DIR = Path(os.environ.get("KOKORO_MODEL_DIR", ROOT))
if not (MODEL_DIR / "config.json").is_file() and (ROOT / "model" / "config.json").is_file():
    MODEL_DIR = ROOT / "model"
MODEL_PATH = MODEL_DIR / "kokoro-v1_0.pth"
CONFIG_PATH = MODEL_DIR / "config.json"
VOICE_DIR = MODEL_DIR / "voices"
OUTPUT_DIR = ROOT / "outputs"
OUTPUT_DIR.mkdir(exist_ok=True)
HISTORY_DB = OUTPUT_DIR / "kokoro-history.sqlite3"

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

PROMPTS = {
    "01 | Relief masked as annoyance": "Oh—I [thought](+2) you’d left! You [scared](-1) me for a second… honestly. I kept telling myself, “You’re probably fine,” but I was still pacing around like an idiot. And then you [walked](+2) in—all casual, like [nothing](+2) happened. I don’t know whether to laugh or be annoyed with you. [Come](+2) here. I’m just [glad](+2) you’re back.",
    "02 | Anxious relief + guilt": "Oh god—you’re [okay](+2). I’m— sorry. I didn’t mean to [snap](-1). I just… I really thought something [happened](+2) to you, and I couldn’t— I couldn’t sit [still](-2). Don’t do that again. [Please](+2). I don’t think I could [take](-1) it.",
    "03 | Suppressed anger melting into tenderness": "You know I was about to [call](-1) the police, right? No— [don’t](+2). Don’t explain. Just… [come](+2) here. God, you’re [cold](-2). Why are you so [cold](-1)?",
    "04 | Jealousy disguised as teasing": "Oh, so you were with [them](-1) the whole time? Hm. No, it’s [fine](+1). I’m fine. I just— you could’ve [texted](+2). That’s all. That’s [all](-1) I’m saying.",
    "05 | Exhausted tenderness, quiet fear": "I’ve been up since [four](+1). I kept checking the [window](-1). You probably think that’s [pathetic](-1). I don’t [care](+1). Sit down—you look [exhausted](-2). I’ll make [tea](+1).",
    "06 | Playful suspicion / mock interrogation": "[Where](-1) were you? And don’t say “out.” I know all your [tells](-1). You’re doing the [thing](-1) with your eyebrow. [Don’t](+1)— don’t you dare [smile](+2) at me.",
    "07 | राहत + नाराज़गी (Relief masked as annoyance)": "अरे—मुझे [लगा](+2) तुम चले गए! तुमने मुझे एक पल के लिए [डरा](-1) दिया… सच में। मैं खुद से कह रहा था, “वो ठीक होगा,” पर मैं यहाँ पागलों की तरह चक्कर काट रहा था। और फिर तुम [आ](+2) गए—बिल्कुल सहज, जैसे कुछ हुआ ही नहीं। समझ नहीं आ रहा—हँसूँ या नाराज़ होऊँ। [इधर](+2) आओ। बस… अच्छा लगा कि तुम [वापस](+2) आ गए।",
    "08 | डर + दबा हुआ गुस्सा (Fear + suppressed anger)": "तुम्हें पता है मैं कितना [डर](+2) गया था? मैं— नहीं, अभी कुछ [मत](-1) बोलो। बस… [यहाँ](+2) आओ। तुम्हारे हाथ [ठंडे](-2) क्यों हैं? तुम बाहर [कब](-1) से हो?",
}


def db_connect():
    conn = sqlite3.connect(HISTORY_DB, timeout=30)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode=WAL")
    conn.execute("""CREATE TABLE IF NOT EXISTS generations (
        id INTEGER PRIMARY KEY AUTOINCREMENT, prompt_key TEXT NOT NULL,
        prompt TEXT NOT NULL, voice TEXT NOT NULL, speed REAL NOT NULL,
        hardware TEXT NOT NULL, file_path TEXT NOT NULL, created_at TEXT NOT NULL
    )""")
    conn.execute("CREATE TABLE IF NOT EXISTS hidden_files (file_path TEXT PRIMARY KEY)")
    return conn


def prompt_key(text):
    return hashlib.sha256(text.strip().encode("utf-8")).hexdigest()


def save_history(text, voice, speed, hardware, output):
    with db_connect() as conn:
        conn.execute("INSERT INTO generations(prompt_key,prompt,voice,speed,hardware,file_path,created_at) VALUES(?,?,?,?,?,?,?)",
                     (prompt_key(text), text.strip(), voice, float(speed), hardware, str(output), datetime.now().astimezone().isoformat(timespec="seconds")))


def import_legacy_audio_files():
    """List WAV files made before history tracking; their original prompts are unavailable."""
    with db_connect() as conn:
        recorded = {row[0] for row in conn.execute("SELECT file_path FROM generations")}
        hidden = {row[0] for row in conn.execute("SELECT file_path FROM hidden_files")}
        for path in OUTPUT_DIR.glob("*.wav"):
            if str(path) in recorded or str(path) in hidden:
                continue
            prompt = f"Legacy audio file: {path.name} (original text and voice metadata unavailable)"
            created = datetime.fromtimestamp(path.stat().st_mtime).astimezone().isoformat(timespec="seconds")
            conn.execute("INSERT INTO generations(prompt_key,prompt,voice,speed,hardware,file_path,created_at) VALUES(?,?,?,?,?,?,?)",
                         (prompt_key(prompt), prompt, "Unknown", 1.0, "Unknown", str(path), created))


def history_groups(query="", voice_filter="All voices", file_filter="Any file", sort_order="Newest first"):
    import_legacy_audio_files()
    with db_connect() as conn:
        rows = conn.execute("SELECT prompt_key, prompt, COUNT(*) AS runs, MIN(created_at) AS first_at, MAX(created_at) AS last_at, GROUP_CONCAT(DISTINCT voice) AS voices FROM generations GROUP BY prompt_key").fetchall()
    q = query.casefold().strip()
    results = []
    with db_connect() as conn:
        for r in rows:
            runs = conn.execute("SELECT voice,file_path FROM generations WHERE prompt_key=?", (r["prompt_key"],)).fetchall()
            voices = sorted({run["voice"] for run in runs})
            available = any(Path(run["file_path"]).is_file() for run in runs)
            missing = any(not Path(run["file_path"]).is_file() for run in runs)
            if q and q not in (r["prompt"] + " " + " ".join(voices)).casefold():
                continue
            if voice_filter != "All voices" and voice_filter not in voices:
                continue
            if file_filter == "Available audio" and not available:
                continue
            if file_filter == "Missing audio" and not missing:
                continue
            state = " · ⚠ missing file(s)" if missing else ""
            results.append((f"{r['last_at']} · {r['runs']} run(s) · {', '.join(voices)}{state} · {r['prompt'][:90]}", r["prompt_key"], r["last_at"]))
    results.sort(key=lambda row: row[2], reverse=(sort_order == "Newest first"))
    return [(label, key) for label, key, _ in results]


def refresh_history(query, voice_filter, file_filter, sort_order):
    choices = history_groups(query, voice_filter, file_filter, sort_order)
    return gr.update(choices=choices, value=None)


def history_runs(group_key):
    if not group_key:
        return gr.update(choices=[], value=None), "No generation selected.", None
    with db_connect() as conn:
        rows = conn.execute("SELECT * FROM generations WHERE prompt_key=? ORDER BY created_at DESC, id DESC", (group_key,)).fetchall()
    choices = [(f"{r['created_at']} · {r['voice']} · {r['speed']}x · {Path(r['file_path']).name}{'' if Path(r['file_path']).is_file() else ' [MISSING]'}", str(r["id"])) for r in rows]
    return gr.update(choices=choices, value=choices[0][1] if choices else None), rows[0]["prompt"] if rows else "No runs found.", rows[0]["file_path"] if rows and Path(rows[0]["file_path"]).is_file() else None


def selected_run(run_id):
    if not run_id:
        return "No generation selected.", None
    with db_connect() as conn:
        r = conn.execute("SELECT * FROM generations WHERE id=?", (int(run_id),)).fetchone()
    if not r:
        return "This history item has been removed.", None
    exists = Path(r["file_path"]).is_file()
    return f"{r['created_at']} · {r['voice']} · {r['speed']}x · {r['hardware']} · {'File available' if exists else 'FILE MISSING'}\n\n{r['prompt']}", r["file_path"] if exists else None


def load_history_run(run_id):
    if not run_id:
        return gr.update(), gr.update(), gr.update(), gr.update(), gr.update(), "Select a run first."
    with db_connect() as conn:
        r = conn.execute("SELECT * FROM generations WHERE id=?", (int(run_id),)).fetchone()
    if not r:
        return gr.update(), gr.update(), gr.update(), gr.update(), gr.update(), "History item not found."
    lang = next((name for name, code in LANGUAGES.items() if r["voice"].startswith(code)), "US English")
    voices = [name for name in VOICE_NAMES if name.startswith(LANGUAGES[lang])]
    return r["prompt"], lang, gr.update(choices=voices, value=r["voice"]), r["speed"], r["hardware"], "Prompt and generation settings loaded for editing."


def delete_history_run(run_id, delete_file=False):
    if not run_id:
        return "Select a run first.", gr.update(choices=[], value=None), gr.update(choices=[], value=None), "", None
    with db_connect() as conn:
        r = conn.execute("SELECT * FROM generations WHERE id=?", (int(run_id),)).fetchone()
        if not r:
            return "History item not found.", gr.update(choices=[], value=None), gr.update(choices=[], value=None), "", None
        path = Path(r["file_path"])
        if delete_file and path.is_file():
            path.unlink()
        if not delete_file:
            conn.execute("INSERT OR IGNORE INTO hidden_files(file_path) VALUES(?)", (str(path),))
        conn.execute("DELETE FROM generations WHERE id=?", (int(run_id),))
        remaining = conn.execute("SELECT COUNT(*) FROM generations WHERE prompt_key=?", (r["prompt_key"],)).fetchone()[0]
        if not remaining:
            key = None
        else:
            key = r["prompt_key"]
    msg = "History entry and audio file deleted." if delete_file else "History entry deleted; audio file kept."
    groups = history_groups()
    group_update = gr.update(choices=groups, value=key)
    runs_update, details, audio = history_runs(key) if key else (gr.update(choices=[], value=None), "", None)
    return msg, group_update, runs_update, details, audio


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
    output = OUTPUT_DIR / f"kokoro-{time.strftime('%Y%m%d-%H%M%S')}-{time.time_ns() % 1000000:06d}.wav"
    sf.write(output, audio, SAMPLE_RATE)
    save_history(text, voice, speed, hardware, output)
    return str(output), f"Generated {len(text.strip())} characters with {voice} on {hardware}. Saved to {output.name}."


def start_generate(text, voice, speed, hardware):
    if not text or not text.strip():
        raise gr.Error("Enter text to generate speech.")
    with db_connect() as conn:
        old = conn.execute("SELECT * FROM generations WHERE prompt_key=? AND voice=? AND speed=? AND hardware=? ORDER BY created_at DESC LIMIT 1",
                           (prompt_key(text), voice, float(speed), hardware)).fetchone()
    if old:
        file_path = old["file_path"]
        exists = Path(file_path).is_file()
        status_text = (f"⚠️ This exact text, voice, speed, and device were generated on {old['created_at']}. "
                       f"{'The saved audio is ready above to listen.' if exists else 'The recorded audio file is missing from disk.'} "
                       "Choose **Generate anyway** to create a new copy.")
        return file_path if exists else None, status_text, gr.update(visible=True), gr.update(choices=history_groups())
    audio, status_text = generate(text, voice, speed, hardware)
    return audio, status_text, gr.update(visible=False), gr.update(choices=history_groups())


def force_generate(text, voice, speed, hardware):
    audio, status_text = generate(text, voice, speed, hardware)
    return audio, status_text, gr.update(visible=False), gr.update(choices=history_groups())


def stream_generate(text, voice, speed, hardware):
    chunks = []
    for chunk in synth_chunks(text, voice, speed, hardware):
        chunks.append(chunk)
        yield SAMPLE_RATE, np.concatenate(chunks)
    if chunks:
        output = OUTPUT_DIR / f"kokoro-stream-{time.strftime('%Y%m%d-%H%M%S')}-{time.time_ns() % 1000000:06d}.wav"
        sf.write(output, np.concatenate(chunks), SAMPLE_RATE)
        save_history(text, voice, speed, hardware, output)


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
#sample-row button, #prompt-samples button {font-weight:600}
"""

with gr.Blocks(title="Kokoro TTS · Local", theme=gr.themes.Soft(primary_hue="orange", neutral_hue="zinc"), css=CSS) as demo:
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
                    regenerate_button = gr.Button("Generate anyway", visible=False, variant="secondary")
                    with gr.Accordion("🎭 Emotional sample prompts", open=True):
                        gr.Markdown("Click a prompt to load it into the input box. The stress modifiers are Kokoro's `[word](+2)` / `[word](-1)` syntax.")
                        with gr.Column(elem_id="prompt-samples"):
                            for prompt_title, prompt_text in PROMPTS.items():
                                gr.Button(prompt_title).click(lambda value=prompt_text: value, outputs=text)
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
                with gr.Tab("History") as history_tab:
                    gr.Markdown("### Generation history\nRuns with identical text are grouped together. Select a group to see every voice and generation time. Missing audio files are marked.")
                    with gr.Row():
                        history_search = gr.Textbox(label="Search text", placeholder="Search history…")
                    history_voice_filter = gr.Dropdown(["All voices", "Unknown"] + VOICE_NAMES, value="All voices", label="Voice filter")
                    with gr.Row():
                        history_file_filter = gr.Dropdown(["Any file", "Available audio", "Missing audio"], value="Any file", label="Audio file status")
                        history_sort = gr.Dropdown(["Newest first", "Oldest first"], value="Newest first", label="Sort groups")
                    group_choices = history_groups()
                    group_picker = gr.Dropdown(label="Prompt groups · newest first", choices=group_choices, value=group_choices[0][1] if group_choices else None)
                    run_picker = gr.Dropdown(label="Runs for this prompt · newest first", choices=[])
                    history_details = gr.Textbox(label="Selected run", lines=5, interactive=False)
                    history_audio = gr.Audio(label="Saved audio", type="filepath")
                    with gr.Row():
                        load_history_button = gr.Button("Load text and settings into editor")
                        delete_record_button = gr.Button("Delete history entry")
                        delete_both_button = gr.Button("Delete entry + audio file", variant="stop")
                    history_status = gr.Markdown()
    language.change(set_voices, inputs=language, outputs=voice)
    generate_button.click(start_generate, inputs=[text, voice, speed, hardware], outputs=[output_audio, status, regenerate_button, group_picker])
    regenerate_button.click(force_generate, inputs=[text, voice, speed, hardware], outputs=[output_audio, status, regenerate_button, group_picker])
    tokenize_button.click(tokenize, inputs=[text, voice], outputs=token_output)
    stream_event = stream_button.click(stream_generate, inputs=[text, voice, speed, hardware], outputs=stream_audio)
    stop_button.click(fn=None, cancels=[stream_event])
    for filter_control in [history_search, history_voice_filter, history_file_filter, history_sort]:
        filter_control.change(refresh_history, inputs=[history_search, history_voice_filter, history_file_filter, history_sort], outputs=group_picker)
    history_tab.select(refresh_history, inputs=[history_search, history_voice_filter, history_file_filter, history_sort], outputs=group_picker)
    group_picker.change(history_runs, inputs=group_picker, outputs=[run_picker, history_details, history_audio])
    run_picker.change(selected_run, inputs=run_picker, outputs=[history_details, history_audio])
    load_history_button.click(load_history_run, inputs=run_picker, outputs=[text, language, voice, speed, hardware, history_status])
    delete_record_button.click(lambda run: delete_history_run(run, False), inputs=run_picker, outputs=[history_status, group_picker, run_picker, history_details, history_audio])
    delete_both_button.click(lambda run: delete_history_run(run, True), inputs=run_picker, outputs=[history_status, group_picker, run_picker, history_details, history_audio])

if __name__ == "__main__":
    demo.queue().launch(
        server_name="127.0.0.1",
        server_port=7860,
        inbrowser=True,
        share=False,
    )
