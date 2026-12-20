/** One-click sample prompts: quotes, classics and emotional prompt gallery. */

import { useMemo, useState } from "react";
import type { Samples } from "../types";
import { Icon } from "./ui";

interface Props {
  samples: Samples | null;
  onPick: (text: string) => void;
}

export default function SamplesPanel({ samples, onPick }: Props) {
  const [showEmotional, setShowEmotional] = useState(false);
  const entries = useMemo(
    () => Object.entries(samples?.emotional_prompts ?? {}),
    [samples],
  );

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <button
          onClick={() => onPick(samples?.quotes[Math.floor(Math.random() * (samples?.quotes.length ?? 0))] ?? "")}
          className="inline-flex items-center gap-1.5 rounded-full border border-ink-600 bg-ink-800 px-3 py-1.5 text-xs font-medium text-zinc-300 transition-colors hover:border-flame-500/50 hover:text-flame-300"
        >
          <Icon name="sparkle" className="h-3.5 w-3.5" /> Random quote
        </button>
        <button
          onClick={() => onPick(samples?.gatsby ?? "")}
          className="inline-flex items-center gap-1.5 rounded-full border border-ink-600 bg-ink-800 px-3 py-1.5 text-xs font-medium text-zinc-300 transition-colors hover:border-flame-500/50 hover:text-flame-300"
        >
          🛥️ The Great Gatsby
        </button>
        <button
          onClick={() => onPick(samples?.frankenstein ?? "")}
          className="inline-flex items-center gap-1.5 rounded-full border border-ink-600 bg-ink-800 px-3 py-1.5 text-xs font-medium text-zinc-300 transition-colors hover:border-flame-500/50 hover:text-flame-300"
        >
          👻 Frankenstein
        </button>
      </div>

      <div className="rounded-lg border border-ink-700 bg-ink-850">
        <button
          onClick={() => setShowEmotional((value) => !value)}
          className="flex w-full items-center justify-between px-3 py-2 text-left text-xs font-semibold text-zinc-300 transition-colors hover:text-flame-300"
        >
          <span>
            🎭 Emotional sample prompts <span className="font-normal text-zinc-500">({entries.length})</span>
          </span>
          <svg
            viewBox="0 0 24 24"
            className={`h-3.5 w-3.5 text-zinc-500 transition-transform ${showEmotional ? "rotate-180" : ""}`}
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
          >
            <path d="M6 9l6 6 6-6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
        {showEmotional && (
          <div className="flex flex-col gap-1 border-t border-ink-700 p-2">
            {entries.map(([title]) => (
              <button
                key={title}
                onClick={() => onPick((samples?.emotional_prompts ?? {})[title] ?? "")}
                className="rounded-md px-2.5 py-1.5 text-left text-xs text-zinc-400 transition-colors hover:bg-ink-800 hover:text-zinc-200"
                title="Load this prompt into the editor"
              >
                {title}
              </button>
            ))}
            <p className="px-2.5 py-1.5 text-[11px] leading-relaxed text-zinc-600">
              Prompts use Kokoro stress syntax: <code className="text-flame-400/80">[word](+2)</code> raises,
              <code className="text-flame-400/80"> [word](-1)</code> lowers stress.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
