/** Generate view: synthesis, duplicate-run detection, tokenization, prosody tips. */

import { useState } from "react";
import type { ReactNode } from "react";
import * as api from "../api";
import type { Run, TokenRow } from "../types";
import AudioPlayer from "./AudioPlayer";
import { Badge, Button, formatDuration, Icon, Modal, Spinner } from "./ui";

interface Props {
  text: string;
  voice: string;
  language: string;
  speed: number;
  device: string;
  onGenerated: () => void;
  toast: (kind: "success" | "error" | "info", message: string) => void;
}

export default function GenerateView({ text, voice, language, speed, device, onGenerated, toast }: Props) {
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Run | null>(null);
  const [reuse, setReuse] = useState<Run | null>(null);
  const [tokens, setTokens] = useState<TokenRow[] | null>(null);
  const [tokenBusy, setTokenBusy] = useState(false);

  async function doGenerate(force: boolean) {
    if (!text.trim()) {
      toast("error", "Enter some text to speak first.");
      return;
    }
    setBusy(true);
    try {
      if (!force) {
        const { run } = await api.lookupRun({ text, voice, speed, device });
        if (run && run.available) {
          setReuse(run);
          setBusy(false);
          return;
        }
      }
      const run = await api.generate({ text, voice, speed, device });
      setResult(run);
      onGenerated();
      toast(
        "success",
        `Generated ${run.characters ?? text.trim().length} characters in ${run.generation_time_s ?? "?"}s · ${formatDuration(run.duration_s)}`,
      );
    } catch (err) {
      toast("error", err instanceof Error ? err.message : "Generation failed");
    } finally {
      setBusy(false);
    }
  }

  async function doTokenize() {
    if (!text.trim()) {
      toast("error", "Enter some text to tokenize first.");
      return;
    }
    setTokenBusy(true);
    try {
      const res = await api.tokenize(text, language);
      setTokens(res.tokens);
      if (res.tokens.length === 0) toast("info", res.message ?? "No tokens returned.");
    } catch (err) {
      toast("error", err instanceof Error ? err.message : "Tokenization failed");
    } finally {
      setTokenBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      {/* ── Output ───────────────────────────────────────────────── */}
      <section className="rounded-[22px] border border-line bg-surface shadow-[var(--shadow-sm)]">
        <header className="flex items-center justify-between gap-3 border-b border-line px-5 py-3.5">
          <span className="label-caps">Output</span>
          {busy ? (
            <span className="flex items-center gap-2 text-xs text-golddeep">
              <Spinner /> synthesizing…
            </span>
          ) : null}
        </header>
        <div className="p-5">
          {result ? (
            <div className="space-y-3">
              <AudioPlayer src={result.audio_url} downloadUrl={result.download_url} autoPlay />
              <div className="flex flex-wrap items-center gap-1.5">
                <Badge tone="gold">{result.voice}</Badge>
                <Badge>{result.speed.toFixed(2)}x</Badge>
                <Badge>{result.device === "cuda" ? "GPU" : "CPU"}</Badge>
                <Badge tone="live">{formatDuration(result.duration_s)}</Badge>
                <Badge>
                  {new Date(result.created_at).toLocaleString(undefined, {
                    month: "short",
                    day: "numeric",
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </Badge>
                <a
                  href={result.download_url}
                  className="ml-auto inline-flex items-center gap-1.5 font-mono text-[11px] text-dim transition-colors duration-200 hover:text-golddeep"
                >
                  <Icon name="download" className="h-3.5 w-3.5" /> {result.filename}
                </a>
              </div>
            </div>
          ) : (
            <EmptyState busy={busy} />
          )}
          <div className="mt-5 flex items-center justify-between gap-3">
            <p className="hidden text-[11px] text-dim sm:block">
              <kbd className="rounded-md border border-line bg-surface2 px-1.5 py-0.5 font-mono text-[10px]">Ctrl</kbd>
              {" + "}
              <kbd className="rounded-md border border-line bg-surface2 px-1.5 py-0.5 font-mono text-[10px]">Enter</kbd>{" "}
              to generate
            </p>
            <Button variant="primary" size="lg" id="generate-action" loading={busy} onClick={() => void doGenerate(false)}>
              {busy ? "Generating…" : "Generate"}
            </Button>
          </div>
        </div>
      </section>

      {/* ── Tokens ───────────────────────────────────────────────── */}
      <section className="rounded-[22px] border border-line bg-surface shadow-[var(--shadow-sm)]">
        <header className="flex items-center justify-between gap-3 border-b border-line px-5 py-3.5">
          <span className="label-caps">Tokens & Phonemes</span>
          <Button size="sm" loading={tokenBusy} onClick={() => void doTokenize()}>
            Tokenize
          </Button>
        </header>
        <div className="p-5">
          {tokens ? (
            tokens.length ? (
              <div className="max-h-44 space-y-1.5 overflow-y-auto pr-1">
                {tokens.map((token, index) => (
                  <div key={index} className="rounded-xl border border-line bg-surface2 px-3.5 py-2 text-xs leading-relaxed">
                    <div className="text-ink">{token.text}</div>
                    <div className="font-mono text-[11px] text-golddeep">{token.phonemes}</div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-dim">No tokens returned.</p>
            )
          ) : (
            <p className="text-xs leading-relaxed text-muted">
              See exactly how Kokoro splits text into graphemes and IPA phonemes —{" "}
              <span className="font-serif text-sm italic text-ink">the score it will read from.</span> Context
              limit is 510 phoneme tokens per chunk.
            </p>
          )}
        </div>
      </section>

      {/* ── Prosody tips ─────────────────────────────────────────── */}
      <section className="rounded-[22px] border border-line bg-surface shadow-[var(--shadow-sm)]">
        <header className="flex items-center gap-3 border-b border-line px-5 py-3.5">
          <span className="label-caps">Pronunciation & Prosody</span>
        </header>
        <div className="p-5">
          <ul className="space-y-2.5 text-xs leading-relaxed text-muted">
            <li>
              <span className="font-medium text-ink">Custom pronunciation</span> — Markdown links with{" "}
              <Code>/slashes/</Code>: <Code>[Kokoro](/kˈOkəɹO/)</Code>
            </li>
            <li>
              <span className="font-medium text-ink">Intonation</span> — punctuation shapes delivery:{" "}
              <Code>;:,.!?—…&quot;()&quot;&quot;</Code> or stress marks <Code>ˈ ˌ</Code>
            </li>
            <li>
              <span className="font-medium text-ink">Lower stress</span> — <Code>[one level](-1)</Code> or{" "}
              <Code>[two levels](-2)</Code>
            </li>
            <li>
              <span className="font-medium text-ink">Raise stress</span> — <Code>[word](+2)</Code> works best on
              short, normally unstressed words
            </li>
          </ul>
        </div>
      </section>

      {/* ── Reuse modal ──────────────────────────────────────────── */}
      <Modal
        open={reuse !== null}
        title="Identical generation found"
        onClose={() => setReuse(null)}
        footer={
          <>
            <Button onClick={() => setReuse(null)}>Use existing audio</Button>
            <Button
              variant="primary"
              onClick={() => {
                setReuse(null);
                void doGenerate(true);
              }}
            >
              Generate anyway
            </Button>
          </>
        }
      >
        {reuse ? (
          <div className="space-y-3 text-sm">
            <p className="text-muted">
              This exact text, voice, speed and device were generated on{" "}
              <span className="font-medium text-ink">{new Date(reuse.created_at).toLocaleString()}</span>. Reuse the
              saved audio or create a fresh copy.
            </p>
            <AudioPlayer src={reuse.audio_url} downloadUrl={reuse.download_url} compact />
          </div>
        ) : null}
      </Modal>
    </div>
  );
}

function EmptyState({ busy }: { busy: boolean }) {
  return (
    <div className="flex h-28 flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-line bg-surface2/60 text-center">
      {busy ? (
        <p className="text-xs text-golddeep">Shaping the voice…</p>
      ) : (
        <>
          <span className="flex h-9 w-9 items-center justify-center rounded-full border border-gold/25 bg-gold/8 text-gold">
            <Icon name="wave" className="h-4 w-4" />
          </span>
          <p className="font-serif text-base italic text-dim">Your voice will take shape here.</p>
        </>
      )}
    </div>
  );
}

function Code({ children }: { children: ReactNode }) {
  return <code className="rounded-md border border-line bg-surface2 px-1.5 py-0.5 font-mono text-[11px] text-golddeep">{children}</code>;
}
