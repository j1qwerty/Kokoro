/** Left column: composition editor, sample prompts, voice & hardware settings. */

import type { ReactNode } from "react";
import type { Device, Health, Samples } from "../types";
import { Icon, Select } from "./ui";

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

const DEVICE_LABELS: Record<string, string> = {
  cpu: "CPU",
  cuda: "NVIDIA GPU (CUDA)",
};

interface Props {
  health: Health | null;
  samples: Samples | null;
  text: string;
  onTextChange: (text: string) => void;
  language: string;
  onLanguageChange: (language: string) => void;
  voice: string;
  onVoiceChange: (voice: string) => void;
  device: Device;
  onDeviceChange: (device: Device) => void;
  speed: number;
  onSpeedChange: (speed: number) => void;
}

export default function EditorPanel({
  health,
  samples,
  text,
  onTextChange,
  language,
  onLanguageChange,
  voice,
  onVoiceChange,
  device,
  onDeviceChange,
  speed,
  onSpeedChange,
}: Props) {
  const voices = health?.voices_for_language?.[language] ?? [];
  const emotional = Object.entries(samples?.emotional_prompts ?? {});

  return (
    <div className="space-y-5">
      {/* ── Text composition ──────────────────────────────────────── */}
      <section className="rounded-[22px] border border-line bg-surface shadow-[var(--shadow-sm)]">
        <header className="flex items-center justify-between gap-3 border-b border-line px-5 py-3.5">
          <span className="label-caps">Composition</span>
          {text ? (
            <button
              onClick={() => onTextChange("")}
              className="text-[11px] tracking-[0.1em] text-dim transition-colors duration-200 hover:text-golddeep"
            >
              CLEAR
            </button>
          ) : null}
        </header>
        <div className="p-5">
          <textarea
            value={text}
            onChange={(e) => onTextChange(e.target.value)}
            placeholder="Type or paste text to speak…"
            rows={7}
            className="w-full resize-y rounded-2xl border border-line bg-surface2 px-4 py-3 font-serif text-[17px] leading-relaxed text-ink placeholder:font-sans placeholder:text-dim focus:border-gold/50 focus:outline-none"
            style={{ transition: "border-color 0.2s cubic-bezier(0.22,1,0.36,1)" }}
          />
          <div className="mt-2 flex items-center justify-between text-[11px] text-dim">
            <span className="font-mono tabular-nums">{text.length.toLocaleString()} characters</span>
            {text.length > 5000 ? <span className="text-golddeep">long text — prefer Stream mode</span> : null}
          </div>

          {/* Sample prompts */}
          <div className="mt-4 flex flex-wrap gap-2">
            <PromptChip
              onClick={() =>
                onTextChange(samples?.quotes[Math.floor(Math.random() * (samples?.quotes.length ?? 0))] ?? "")
              }
            >
              <Icon name="sparkle" className="h-3.5 w-3.5 text-gold" /> Random quote
            </PromptChip>
            <PromptChip onClick={() => onTextChange(samples?.gatsby ?? "")}>The Great Gatsby</PromptChip>
            <PromptChip onClick={() => onTextChange(samples?.frankenstein ?? "")}>Frankenstein</PromptChip>
          </div>

          {/* Emotional prompts */}
          <details className="group mt-3 rounded-2xl border border-line bg-surface2">
            <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-2.5 text-xs font-medium text-muted transition-colors duration-200 hover:text-golddeep">
              <span>
                Emotional prompts <span className="text-dim">({emotional.length})</span>
              </span>
              <svg
                viewBox="0 0 24 24"
                className="h-3.5 w-3.5 text-dim transition-transform duration-300 group-open:rotate-180"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
              >
                <path d="M6 9l6 6 6-6" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </summary>
            <div className="flex flex-col gap-0.5 border-t border-line px-2 py-2">
              {emotional.map(([title, promptText]) => (
                <button
                  key={title}
                  onClick={() => onTextChange(promptText)}
                  className="rounded-xl px-3 py-1.5 text-left text-xs text-muted transition-colors duration-200 hover:bg-surface hover:text-ink"
                  title="Load this prompt into the editor"
                >
                  {title}
                </button>
              ))}
              <p className="px-3 py-1.5 text-[11px] leading-relaxed text-dim">
                Prompts use Kokoro stress syntax —{" "}
                <code className="font-mono text-golddeep">[word](+2)</code> raises,{" "}
                <code className="font-mono text-golddeep">[word](-1)</code> lowers.
              </p>
            </div>
          </details>
        </div>
      </section>

      {/* ── Voice ────────────────────────────────────────────────── */}
      <section className="rounded-[22px] border border-line bg-surface shadow-[var(--shadow-sm)]">
        <header className="flex items-center justify-between gap-3 border-b border-line px-5 py-3.5">
          <span className="label-caps">Voice</span>
          <span className="font-mono text-[11px] text-dim">{voices.length} available</span>
        </header>
        <div className="space-y-4 p-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Select label="Language" value={language} onChange={(e) => onLanguageChange(e.target.value)}>
              {LANGUAGES.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </Select>
            <Select label="Voice" value={voice} onChange={(e) => onVoiceChange(e.target.value)}>
              {voices.length === 0 && <option value="">—</option>}
              {voices.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </Select>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Select
              label="Hardware"
              value={device}
              onChange={(e) => onDeviceChange(e.target.value as Device)}
              hint={health?.cuda_available ? "CUDA driver detected" : "No CUDA detected — CPU inference"}
            >
              {(health?.devices ?? ["cpu"]).map((d) => (
                <option key={d} value={d}>
                  {DEVICE_LABELS[d] ?? d}
                </option>
              ))}
            </Select>

            <label className="block">
              <span className="mb-1.5 flex items-center justify-between text-[11px] font-medium tracking-[0.14em] text-muted uppercase">
                <span>Speed</span>
                <span className="font-mono text-[12px] normal-case text-golddeep">{speed.toFixed(2)}x</span>
              </span>
              <input
                type="range"
                min="0.5"
                max="2"
                step="0.05"
                value={speed}
                onChange={(e) => onSpeedChange(Number(e.target.value))}
                className="mt-2 w-full"
              />
              <span className="mt-1 flex justify-between text-[10px] text-dim">
                <span>0.5x</span>
                <span>1.0x</span>
                <span>2.0x</span>
              </span>
            </label>
          </div>
        </div>
      </section>
    </div>
  );
}

function PromptChip({ children, onClick }: { children: ReactNode; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface2 px-3 py-1.5 text-xs font-medium text-muted transition-all duration-200 hover:border-gold/40 hover:text-golddeep"
    >
      {children}
    </button>
  );
}
