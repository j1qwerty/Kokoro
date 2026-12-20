/** Generate tab: synthesis, duplicate-run detection, tokenization and pronunciation tips. */

import { useState } from "react";
import * as api from "../api";
import type { Run, TokenRow } from "../types";
import AudioPlayer from "./AudioPlayer";
import { Badge, Button, formatDuration, Icon, Modal, Panel, Spinner } from "./ui";

interface Props {
  text: string;
  voice: string;
  language: string;
  speed: number;
  device: string;
  onGenerated: () => void;
  toast: (kind: "success" | "error" | "info", message: string) => void;
}

type ReuseCandidate = { run: Run; identical: boolean };

export default function GenerateTab({ text, voice, language, speed, device, onGenerated, toast }: Props) {
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Run | null>(null);
  const [reuse, setReuse] = useState<ReuseCandidate | null>(null);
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
          setReuse({ run, identical: true });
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
    <div className="space-y-4">
      <Panel
        title="Output audio"
        actions={
          busy ? (
            <span className="flex items-center gap-2 text-xs text-zinc-500">
              <Spinner /> synthesizing…
            </span>
          ) : null
        }
      >
        {result ? (
          <div className="space-y-3">
            <AudioPlayer src={result.audio_url} downloadUrl={result.download_url} autoPlay />
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge tone="flame">{result.voice}</Badge>
              <Badge>{result.speed.toFixed(2)}x</Badge>
              <Badge>{result.device === "cuda" ? "GPU" : "CPU"}</Badge>
              <Badge tone="green">{formatDuration(result.duration_s)}</Badge>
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
                className="ml-auto inline-flex items-center gap-1.5 text-xs text-zinc-400 transition-colors hover:text-flame-300"
              >
                <Icon name="download" className="h-3.5 w-3.5" /> {result.filename}
              </a>
            </div>
          </div>
        ) : (
          <div className="flex h-24 flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-ink-600 bg-ink-850/60 text-center">
            <Icon name="wave" className="h-6 w-6 text-zinc-600" />
            <p className="text-xs text-zinc-500">Generated speech will appear here</p>
          </div>
        )}
        <div className="mt-4 flex items-center justify-between gap-3">
          <p className="text-[11px] text-zinc-600">
            Tip: press <kbd className="rounded border border-ink-600 bg-ink-800 px-1.5 py-0.5 font-mono">Ctrl</kbd> +{" "}
            <kbd className="rounded border border-ink-600 bg-ink-800 px-1.5 py-0.5 font-mono">Enter</kbd> to
            generate
          </p>
          <Button variant="primary" size="lg" loading={busy} onClick={() => void doGenerate(false)}>
            {busy ? "Generating…" : "Generate"}
          </Button>
        </div>
      </Panel>

      <Panel
        title="Tokens & phonemes"
        actions={
          <Button size="sm" loading={tokenBusy} onClick={() => void doTokenize()}>
            Tokenize
          </Button>
        }
      >
        {tokens ? (
          tokens.length ? (
            <div className="max-h-44 space-y-1.5 overflow-y-auto pr-1">
              {tokens.map((token, index) => (
                <div key={index} className="rounded-md bg-ink-850 px-3 py-2 text-xs leading-relaxed">
                  <div className="text-zinc-300">{token.text}</div>
                  <div className="font-mono text-[11px] text-flame-400/90">{token.phonemes}</div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-zinc-500">No tokens returned.</p>
          )
        ) : (
          <p className="text-xs leading-relaxed text-zinc-500">
            See exactly how Kokoro splits your text into graphemes and IPA phoneme tokens before synthesis
            (context limit: 510 phoneme tokens per chunk).
          </p>
        )}
      </Panel>

      <Panel title="Pronunciation & prosody tips">
        <ul className="space-y-2 text-xs leading-relaxed text-zinc-400">
          <li>
            <span className="text-zinc-200">Custom pronunciation</span> — Markdown link syntax with{" "}
            <code className="rounded bg-ink-800 px-1 py-0.5 font-mono text-flame-400/90">/slashes/</code>:{" "}
            <code className="rounded bg-ink-800 px-1 py-0.5 font-mono text-[11px]">[Kokoro](/kˈOkəɹO/)</code>
          </li>
          <li>
            <span className="text-zinc-200">Intonation</span> — punctuation shapes delivery:{" "}
            <code className="rounded bg-ink-800 px-1 py-0.5 font-mono text-[11px]">;:,.!?—…&quot;()&quot;&quot;</code>{" "}
            or stress marks <code className="rounded bg-ink-800 px-1 py-0.5 font-mono text-[11px]">ˈ ˌ</code>
          </li>
          <li>
            <span className="text-zinc-200">Lower stress</span> —{" "}
            <code className="rounded bg-ink-800 px-1 py-0.5 font-mono text-[11px]">[one level](-1)</code> or{" "}
            <code className="rounded bg-ink-800 px-1 py-0.5 font-mono text-[11px]">[two levels](-2)</code>
          </li>
          <li>
            <span className="text-zinc-200">Raise stress</span> —{" "}
            <code className="rounded bg-ink-800 px-1 py-0.5 font-mono text-[11px]">[word](+2)</code> works best on
            short, normally unstressed words
          </li>
        </ul>
      </Panel>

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
            <p className="text-zinc-400">
              This exact text, voice, speed and device were generated on{" "}
              <span className="text-zinc-200">{new Date(reuse.run.created_at).toLocaleString()}</span>. You can
              reuse the saved audio or generate a fresh copy.
            </p>
            <AudioPlayer src={reuse.run.audio_url} downloadUrl={reuse.run.download_url} compact />
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
