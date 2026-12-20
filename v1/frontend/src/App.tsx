/** Kokoro TTS Studio — application shell: ambient light, three columns on desktop,
 *  bottom-tab navigation on mobile, light/dark themes. */

import { useCallback, useEffect, useMemo, useState } from "react";
import * as api from "./api";
import type { Device, Health, Run, Samples, Toast } from "./types";
import BottomNav, { type MobileTab } from "./components/BottomNav";
import EditorPanel from "./components/EditorPanel";
import GenerateView from "./components/GenerateView";
import Header from "./components/Header";
import LibraryPanel from "./components/LibraryPanel";
import StreamView from "./components/StreamView";
import { Badge, Toaster } from "./components/ui";

type Theme = "light" | "dark";

const THEME_KEY = "kokoro-theme";

function loadTheme(): Theme {
  try {
    const stored = localStorage.getItem(THEME_KEY);
    if (stored === "light" || stored === "dark") return stored;
  } catch {
    /* private mode etc. */
  }
  return "light"; // Ivory & gold is the house style — light is the default.
}

export default function App() {
  const [theme, setTheme] = useState<Theme>(loadTheme);
  const [health, setHealth] = useState<Health | null>(null);
  const [samples, setSamples] = useState<Samples | null>(null);
  const [toastList, setToastList] = useState<Toast[]>([]);
  const [mobileTab, setMobileTab] = useState<MobileTab>("create");
  const [mode, setMode] = useState<"generate" | "stream">("generate"); // desktop segmented

  const [text, setText] = useState("");
  const [language, setLanguage] = useState("US English");
  const [voice, setVoice] = useState("af_heart");
  const [device, setDevice] = useState<Device>("cpu");
  const [speed, setSpeed] = useState(1.0);

  /* ------------------------------------------------------------ theme */

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", theme === "dark" ? "#12100c" : "#f8f4ef");
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch {
      /* ignore */
    }
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setTheme((current) => (current === "light" ? "dark" : "light"));
  }, []);

  /* --------------------------------------------------- health + samples */

  const loadHealth = useCallback(async () => {
    try {
      setHealth(await api.getHealth());
    } catch {
      toast("error", "Backend unreachable — is the server running?");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const toast = useCallback((kind: Toast["kind"], message: string) => {
    setToastList((current) => [...current, { id: Date.now() + Math.random(), kind, message }].slice(-4));
  }, []);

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

  const voicesForLang = useMemo(() => health?.voices_for_language?.[language] ?? [], [health, language]);

  useEffect(() => {
    if (voicesForLang.length === 0) return;
    if (!voicesForLang.includes(voice)) setVoice(voicesForLang[0]);
  }, [voicesForLang, voice]);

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
      setMobileTab("create");
      setMode("generate");
      toast("info", "Loaded prompt and settings into the editor.");
    },
    [health, toast],
  );

  /* --------------------------------------------------------- ctrl+enter */

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
        setMode("generate");
        setMobileTab("create");
        document.getElementById("generate-action")?.click();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const allVoices = useMemo(
    () => (health?.voices_for_language ? Object.values(health.voices_for_language).flat() : []),
    [health],
  );

  /* ------------------------------------------------------------ shell */

  return (
    <div className="flex h-dvh flex-col overflow-hidden">
      {/* Ambient light + grain (fixed backdrop) */}
      <div className="ambient" aria-hidden="true">
        <div className="glow-orb g1" />
        <div className="glow-orb g2" />
        <div className="glow-orb g3" />
      </div>

      <Header health={health} theme={theme} onToggleTheme={toggleTheme} />

      {/* ── Desktop: editor · studio · library (always visible) ── */}
      <main className="hidden min-h-0 flex-1 grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)_minmax(0,0.9fr)] gap-5 overflow-hidden px-6 py-5 xl:grid">
        <div className="min-h-0 overflow-y-auto pr-1">
          <ColumnTitle serif="Composition" caps="The text" />
          <EditorPanel
            health={health}
            samples={samples}
            text={text}
            onTextChange={setText}
            language={language}
            onLanguageChange={setLanguage}
            voice={voice}
            onVoiceChange={setVoice}
            device={device}
            onDeviceChange={setDevice}
            speed={speed}
            onSpeedChange={setSpeed}
          />
        </div>

        <div className="min-h-0 overflow-y-auto pr-1">
          <div className="flex items-center justify-between gap-4 pb-4">
            <ColumnTitle serif="Studio" caps="Generate & stream" />
            <div className="flex rounded-full border border-line bg-surface p-0.5 shadow-[var(--shadow-sm)]">
              {(["generate", "stream"] as const).map((id) => (
                <button
                  key={id}
                  onClick={() => setMode(id)}
                  className={`rounded-full px-4 py-1.5 text-xs font-medium tracking-[0.08em] uppercase transition-all duration-200 ${
                    mode === id ? "btn-gold" : "text-dim hover:text-muted"
                  }`}
                  style={{ transitionTimingFunction: "cubic-bezier(0.22,1,0.36,1)" }}
                >
                  {id}
                </button>
              ))}
            </div>
          </div>
          {mode === "generate" ? (
            <GenerateView
              text={text}
              voice={voice}
              language={language}
              speed={speed}
              device={device}
              onGenerated={() => void loadHealth()}
              toast={toast}
            />
          ) : (
            <StreamView
              text={text}
              voice={voice}
              speed={speed}
              device={device}
              onGenerated={() => void loadHealth()}
              toast={toast}
            />
          )}
          <p className="px-1 pb-2 text-[11px] text-dim">
            Kokoro-82M · Apache-2.0 weights ·{" "}
            <a
              href="https://huggingface.co/hexgrad/Kokoro-82M"
              className="hover:text-golddeep"
              target="_blank"
              rel="noreferrer"
            >
              hexgrad/Kokoro-82M
            </a>{" "}
            ·{" "}
            <a href="https://github.com/hexgrad/kokoro" className="hover:text-golddeep" target="_blank" rel="noreferrer">
              upstream library
            </a>
          </p>
        </div>

        <div className="min-h-0 overflow-y-auto">
          <ColumnTitle serif="Library" caps="Everything you've made" />
          <LibraryPanel
            voices={allVoices}
            onReloadIntoEditor={loadRunIntoEditor}
            onStatsChanged={() => void loadHealth()}
            toast={toast}
          />
        </div>
      </main>

      {/* ── Mobile / tablet: single column + bottom tabs ── */}
      <main className="min-h-0 flex-1 overflow-y-auto px-4 pt-4 pb-24 xl:hidden">
        {mobileTab === "create" ? (
          <div className="animate-rise space-y-5">
            <MobileTitle serif="Compose" caps="Text & voice" />
            <EditorPanel
              health={health}
              samples={samples}
              text={text}
              onTextChange={setText}
              language={language}
              onLanguageChange={setLanguage}
              voice={voice}
              onVoiceChange={setVoice}
              device={device}
              onDeviceChange={setDevice}
              speed={speed}
              onSpeedChange={setSpeed}
            />
            <GenerateView
              text={text}
              voice={voice}
              language={language}
              speed={speed}
              device={device}
              onGenerated={() => void loadHealth()}
              toast={toast}
            />
          </div>
        ) : null}

        {mobileTab === "stream" ? (
          <div className="animate-rise space-y-5">
            <MobileTitle serif="Stream" caps="Live synthesis" />
            {text.trim() ? (
              <p className="rounded-2xl border border-line bg-surface2 px-4 py-3 font-serif text-sm leading-relaxed whitespace-pre-wrap text-muted line-clamp-3">
                {text}
              </p>
            ) : (
              <p className="rounded-2xl border border-dashed border-line px-4 py-3 text-center text-xs text-dim">
                No text yet — compose on the Create tab, then stream it here.
              </p>
            )}
            <StreamView
              text={text}
              voice={voice}
              speed={speed}
              device={device}
              onGenerated={() => void loadHealth()}
              toast={toast}
            />
          </div>
        ) : null}

        {mobileTab === "library" ? (
          <div className="animate-rise space-y-5">
            <MobileTitle serif="Library" caps="Your history" />
            <LibraryPanel
              voices={allVoices}
              onReloadIntoEditor={loadRunIntoEditor}
              onStatsChanged={() => void loadHealth()}
              toast={toast}
            />
          </div>
        ) : null}

        <p className="pt-4 text-center text-[11px] text-dim">
          Kokoro-82M ·{" "}
          <a href="https://huggingface.co/hexgrad/Kokoro-82M" className="hover:text-golddeep" target="_blank" rel="noreferrer">
            hexgrad/Kokoro-82M
          </a>{" "}
          · <span className="font-mono">{health?.sample_rate ?? 24000} Hz · WAV</span>
        </p>
      </main>

      <BottomNav active={mobileTab} onChange={setMobileTab} />
      <Toaster toasts={toastList} dismiss={(id) => setToastList((list) => list.filter((t) => t.id !== id))} />
    </div>
  );
}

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

function ColumnTitle({ serif, caps }: { serif: string; caps: string }) {
  return (
    <div className="flex items-baseline gap-3 pb-4">
      <h2 className="font-serif text-2xl leading-none text-ink">{serif}</h2>
      <span className="hairline flex-1 translate-y-[-6px]" />
      <span className="text-[10px] font-medium tracking-[0.28em] text-dim uppercase">{caps}</span>
    </div>
  );
}

function MobileTitle({ serif, caps }: { serif: string; caps: string }) {
  return (
    <div className="flex items-baseline justify-between">
      <h2 className="font-serif text-3xl leading-none text-ink">{serif}</h2>
      <Badge>{caps}</Badge>
    </div>
  );
}
