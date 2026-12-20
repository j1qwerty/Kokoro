/** Top bar: script brand lockup, live status chips, theme toggle. */

import type { Health } from "../types";
import { Badge, Icon } from "./ui";

interface Props {
  health: Health | null;
  theme: "light" | "dark";
  onToggleTheme: () => void;
}

export default function Header({ health, theme, onToggleTheme }: Props) {
  const modelBadge = (() => {
    if (!health) return <Badge>connecting…</Badge>;
    if (!health.model_files_present) return <Badge tone="danger">model files missing</Badge>;
    if (health.model_state === "ready") return <Badge tone="live">model ready</Badge>;
    if (health.model_state === "loading") return <Badge tone="amber">loading model…</Badge>;
    return <Badge tone="danger">model error</Badge>;
  })();

  return (
    <header className="relative z-10 border-b border-line bg-bg/85 backdrop-blur-md">
      <div className="mx-auto flex max-w-[1440px] flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 sm:px-6">
        {/* Brand lockup: script word + spaced caps, like a foil-pressed signature. */}
        <a href="/" className="flex items-center gap-3">
          <span className="font-script gold-text text-[2rem] leading-[0.8] sm:text-[2.3rem]">Kokoro</span>
          <span className="label-caps hidden sm:inline-flex">TTS Studio</span>
        </a>

        <div className="ml-auto flex flex-wrap items-center gap-2">
          {modelBadge}
          <span className="hidden items-center gap-2 text-[11px] tracking-[0.08em] text-dim md:flex">
            <span className="font-mono">{health?.voice_count ?? "—"}</span> voices
            <span className="text-line2">·</span>
            <span className="font-mono">{health?.language_count ?? "—"}</span> languages
            {health?.cuda_available ? (
              <>
                <span className="text-line2">·</span>
                <span className="text-gold">CUDA</span>
              </>
            ) : null}
          </span>

          <a
            href="/docs"
            target="_blank"
            rel="noreferrer"
            className="rounded-xl border border-line px-3 py-1.5 text-[11px] font-medium tracking-[0.1em] text-muted transition-colors duration-200 hover:border-gold/40 hover:text-golddeep"
          >
            API Docs
          </a>

          <button
            onClick={onToggleTheme}
            className="flex h-8 w-8 items-center justify-center rounded-xl border border-line bg-surface text-bronze transition-colors duration-200 hover:border-gold/40"
            title={theme === "light" ? "Switch to dark" : "Switch to light"}
            aria-label="Toggle theme"
          >
            <Icon name={theme === "light" ? "moon" : "sun"} className="h-4 w-4" />
          </button>
        </div>
      </div>
    </header>
  );
}
