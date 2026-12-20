/** Kokoro TTS Studio — application shell. */

import { useCallback, useEffect, useRef, useState } from "react";
import * as api from "./api";
import type { Device, Health, Run, Samples, Toast } from "./types";
import GenerateTab from "./components/GenerateTab";
import HistoryTab from "./components/HistoryTab";
import SamplesPanel from "./components/SamplesPanel";
import SettingsPanel from "./components/SettingsPanel";
import StreamTab from "./components/StreamTab";
import { Badge, Icon, Toaster } from "./components/ui";

const LANGUAGES = [
  "US English",
  "UK English",
  "Spanish",
  "French",
  "Hindi",
  "Italian",
  "Brazilian Portuguese",
  "Japanese",
  "Mandarin Chinese",
];

type TabId = "generate" | "stream" | "history";

const TABS: { id: TabId; label: string }[] = [
  { id: "generate", label: "Generate" },
  { id: "stream", label: "Stream" },
  { id: "history", label: "History" },
];

export default function App() {
  const [health, setHealth] = useState<Health | null>(null);
  const [samples, setSamples] = useState<Samples | null>(null);
  const [toastList, setToastList] = useState<Toast[]>([]);
  const [tab, setTab] = useState<TabId>("generate");

  const [text, setText] = useState("");
  const [language, setLanguage] = useState("US English");
  const [voice, setVoice] = useState("af_heart");
  const [device, setDevice] = useState<Device>("cpu");
  const [speed, setSpeed] = useState(1.0);

  const toastSeq = useRef(0);
  const toast = useCallback((kind: Toast["kind"], message: string) => {
    const id = ++toastSeq.current;
    setToastList((current) => [...current, { id, kind, message }].slice(-4));
  }, []);
  const dismissToast = useCallback((id: number) => {
    setToastList((list) => list.filter((toast) => toast.id !== id));
  }, []);

  /* -------------------------------------------------- health + samples */

  const loadHealth = useCallback(async () => {
    try {
      setHealth(await api.getHealth());
    } catch {
      toast("error", "Backend unreachable — is the server running?");
    }
  }, [toast]);

  useEffect(() => {
    void loadHealth();
    void api
      .getSamples()
      .then(setSamples)
      .catch(() => undefined);
  }, [loadHealth]);

  useEffect(() => {
    const interval =
      health && health.model_state === "loading"
        ? setInterval(() => void loadHealth(), 2000)
        : setInterval(() => void loadHealth(), 30000);
    return () => clearInterval(interval);
  }, [health, loadHealth]);

  /* ------------------------------------------------------ voice resets */

  const voicesForLang = health?.voices_for_language?.[language] ?? [];
  useEffect(() => {
    if (voicesForLang.length === 0) return;
    if (!voicesForLang.includes(voice)) setVoice(voicesForLang[0]);
  }, [language, voicesForLang, voice]);

  useEffect(() => {
    if (health && health.devices.length > 0 && !health.devices.includes(device)) {
      setDevice(health.devices[0] as Device);
    }
  }, [health, device]);

  /* ------------------------------------------------------ editor sync */

  const loadRunIntoEditor = useCallback(
    (run: Run) => {
      setText(run.prompt);
      setSpeed(run.speed);
      setDevice(run.device as Device);
      const lang =
        LANGUAGES.find((name) => (health?.voices_for_language?.[name] ?? []).includes(run.voice)) ?? "US English";
      setLanguage(lang);
      setVoice(run.voice);
      setTab("generate");
      toast("info", "Loaded prompt and settings into the editor.");
    },
    [health, toast],
  );

  /* --------------------------------------------------- ctrl+enter keys */

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key === "Enter") setTab("generate");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const modelBadge = (() => {
    if (!health) return <Badge tone="neutral">connecting…</Badge>;
    if (!health.model_files_present)
      return <Badge tone="red">model files missing — run scripts/download_model.py</Badge>;
    if (health.model_state === "ready") return <Badge tone="green">model ready</Badge>;
    if (health.model_state === "loading") return <Badge tone="amber">model loading…</Badge>;
    return <Badge tone="red">model error</Badge>;
  })();

  return (
    <div className="min-h-screen bg-ink-950">
      {/* Header */}
      <header className="border-b border-ink-700 bg-ink-900/80 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-4 px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-flame-600/15 text-flame-500">
              <Icon name="wave" className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-sm font-semibold tracking-wide text-zinc-100">
                Kokoro TTS Studio
                <span className="ml-2 font-mono text-[10px] font-normal text-zinc-600">
                  v{health?.version ?? "…"}
                </span>
              </h1>
              <p className="text-[11px] text-zinc-500">
                Kokoro-82M · 100% local inference · no cloud, no telemetry
              </p>
            </div>
          </div>
          <div className="ml-auto flex flex-wrap items-center gap-2">
            {modelBadge}
            <Badge>{health?.voice_count ?? "—"} voices</Badge>
            <Badge>{health?.language_count ?? LANGUAGES.length} languages</Badge>
            {health?.cuda_available ? <Badge tone="flame">CUDA available</Badge> : null}
            <a
              href="/docs"
              className="rounded-md border border-ink-600 px-2 py-1 text-[11px] text-zinc-400 transition-colors hover:border-flame-500/50 hover:text-flame-300"
              target="_blank"
              rel="noreferrer"
            >
              API docs
            </a>
          </div>
        </div>
      </header>

      <main className="mx-auto grid max-w-7xl grid-cols-1 gap-6 px-6 py-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        {/* Editor column */}
        <div className="space-y-4">
          <section className="rounded-xl border border-ink-700 bg-ink-900 p-4 shadow-lg shadow-black/30">
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Type or paste text to speak…"
              rows={6}
              className="w-full resize-y rounded-lg border border-ink-600 bg-ink-850 px-3.5 py-3 text-sm leading-relaxed text-zinc-200 placeholder:text-zinc-600 focus:border-flame-500 focus:outline-none"
            />
            <div className="mt-2 flex items-center justify-between text-[11px] text-zinc-600">
              <span>{text.length.toLocaleString()} characters</span>
              {text.length > 5000 ? <span className="text-amber-500">long text — prefer Stream mode</span> : null}
              <button
                onClick={() => setText("")}
                className="text-zinc-500 transition-colors hover:text-zinc-300"
                title="Clear text"
              >
                clear
              </button>
            </div>
            <div className="mt-3">
              <SamplesPanel samples={samples} onPick={setText} />
            </div>
          </section>

          <section className="rounded-xl border border-ink-700 bg-ink-900 p-4 shadow-lg shadow-black/30">
            <h2 className="mb-3 text-xs font-semibold tracking-wide text-zinc-400 uppercase">Voice settings</h2>
            <SettingsPanel
              health={health}
              language={language}
              languages={LANGUAGES}
              voice={voice}
              device={device}
              speed={speed}
              onLanguageChange={setLanguage}
              onVoiceChange={setVoice}
              onDeviceChange={setDevice}
              onSpeedChange={setSpeed}
            />
          </section>
        </div>

        {/* Workspace column */}
        <div className="space-y-4">
          <nav className="flex gap-1 rounded-xl border border-ink-700 bg-ink-900 p-1">
            {TABS.map(({ id, label }) => (
              <button
                key={id}
                onClick={() => setTab(id)}
                className={`flex-1 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                  tab === id ? "bg-flame-600/90 text-white" : "text-zinc-400 hover:bg-ink-800 hover:text-zinc-200"
                }`}
              >
                {label}
              </button>
            ))}
          </nav>

          {/* Tabs stay mounted so audio, results and filters survive switching. */}
          <div className={tab === "generate" ? "contents" : "hidden"}>
            <GenerateTab
              text={text}
              voice={voice}
              language={language}
              speed={speed}
              device={device}
              onGenerated={() => void loadHealth()}
              toast={toast}
            />
          </div>
          <div className={tab === "stream" ? "contents" : "hidden"}>
            <StreamTab
              text={text}
              voice={voice}
              speed={speed}
              device={device}
              onGenerated={() => void loadHealth()}
              toast={toast}
            />
          </div>
          <div className={tab === "history" ? "contents" : "hidden"}>
            <HistoryTab
              voices={health?.voices_for_language ? Object.values(health.voices_for_language).flat() : []}
              onReloadIntoEditor={loadRunIntoEditor}
              onStatsChanged={() => void loadHealth()}
              toast={toast}
            />
          </div>
        </div>
      </main>

      <footer className="border-t border-ink-700/60 py-4">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-6 text-[11px] text-zinc-500">
          <span>
            Model weights Apache-2.0 ·{" "}
            <a href="https://huggingface.co/hexgrad/Kokoro-82M" className="hover:text-zinc-300" target="_blank" rel="noreferrer">
              hexgrad/Kokoro-82M
            </a>{" "}
            ·{" "}
            <a href="https://github.com/hexgrad/kokoro" className="hover:text-zinc-300" target="_blank" rel="noreferrer">
              upstream library
            </a>
          </span>
          <span className="font-mono">{health?.sample_rate ?? 24000} Hz · WAV output</span>
        </div>
      </footer>

      <Toaster toasts={toastList} dismiss={dismissToast} />
    </div>
  );
}
