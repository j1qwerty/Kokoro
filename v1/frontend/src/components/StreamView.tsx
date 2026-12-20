/** Stream view: chunked synthesis with live gap-free playback. */

import { useEffect, useRef, useState } from "react";
import * as api from "../api";
import type { Run } from "../types";
import { StreamPlayer } from "../lib/audio";
import AudioPlayer from "./AudioPlayer";
import { Badge, Button, formatDuration, Icon } from "./ui";

interface Props {
  text: string;
  voice: string;
  speed: number;
  device: string;
  onGenerated: () => void;
  toast: (kind: "success" | "error" | "info", message: string) => void;
}

export default function StreamView({ text, voice, speed, device, onGenerated, toast }: Props) {
  const [busy, setBusy] = useState(false);
  const [chunks, setChunks] = useState(0);
  const [buffered, setBuffered] = useState(0);
  const [result, setResult] = useState<Run | null>(null);
  const playerRef = useRef<StreamPlayer | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const sampleRate = 24000;

  useEffect(() => () => stopAll(false), []);

  function stopAll(showToast: boolean) {
    abortRef.current?.abort();
    abortRef.current = null;
    playerRef.current?.stop();
    playerRef.current = null;
    setBusy(false);
    if (showToast) toast("info", "Streaming stopped.");
  }

  async function doStream() {
    if (!text.trim()) {
      toast("error", "Enter some text to speak first.");
      return;
    }
    setBusy(true);
    setChunks(0);
    setBuffered(0);
    setResult(null);
    const controller = new AbortController();
    abortRef.current = controller;
    playerRef.current = new StreamPlayer(sampleRate);

    try {
      await api.streamGenerate({ text, voice, speed, device }, controller.signal, {
        onChunk: (_seq, data) => {
          const duration = playerRef.current?.feed(data, sampleRate) ?? 0;
          setChunks((value) => value + 1);
          setBuffered((value) => value + duration);
        },
        onResult: (run) => {
          setResult(run);
          onGenerated();
          toast("success", `Streamed ${formatDuration(run.duration_s)} of audio · saved to ${run.filename}`);
        },
        onError: (message) => {
          toast("error", message);
        },
      });
    } catch (err) {
      if (!(err instanceof DOMException && err.name === "AbortError")) {
        toast("error", err instanceof Error ? err.message : "Streaming failed");
      }
    } finally {
      setTimeout(() => {
        if (playerRef.current) {
          playerRef.current.stop();
          playerRef.current = null;
        }
      }, 1500);
      abortRef.current = null;
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      <section className="rounded-[22px] border border-line bg-surface shadow-[var(--shadow-sm)]">
        <header className="flex items-center justify-between gap-3 border-b border-line px-5 py-3.5">
          <span className="label-caps">Live Stream</span>
          {busy ? (
            <span className="flex items-center gap-2 text-xs text-golddeep">
              <span className="animate-pulse-dot inline-block h-1.5 w-1.5 rounded-full bg-gold" />
              streaming…
            </span>
          ) : null}
        </header>
        <div className="p-5">
          {result ? (
            <div className="space-y-3">
              <AudioPlayer src={result.audio_url} downloadUrl={result.download_url} />
              <div className="flex flex-wrap items-center gap-1.5">
                <Badge tone="gold">{result.voice}</Badge>
                <Badge tone="live">{formatDuration(result.duration_s)}</Badge>
                <Badge>{chunks} chunks</Badge>
                <a
                  href={result.download_url}
                  className="ml-auto inline-flex items-center gap-1.5 font-mono text-[11px] text-dim transition-colors duration-200 hover:text-golddeep"
                >
                  <Icon name="download" className="h-3.5 w-3.5" /> {result.filename}
                </a>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex h-28 flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-line bg-surface2/60 text-center">
                {busy ? (
                  <>
                    <Icon name="wave" className="h-5 w-5 text-gold" />
                    <p className="text-xs text-golddeep">
                      Playing {formatDuration(buffered)} of audio across {chunks} chunks…
                    </p>
                  </>
                ) : (
                  <>
                    <span className="flex h-9 w-9 items-center justify-center rounded-full border border-gold/25 bg-gold/8 text-gold">
                      <Icon name="wave" className="h-4 w-4" />
                    </span>
                    <p className="font-serif text-base italic text-dim">Audio flows here as it is born.</p>
                  </>
                )}
              </div>
              {busy ? (
                <div className="h-1 overflow-hidden rounded-full bg-surface2">
                  <div
                    className="h-full rounded-full bg-gold transition-all duration-300"
                    style={{ width: `${Math.min(100, (buffered / 60) * 100)}%` }}
                    title="Buffered audio (scaled to 60s)"
                  />
                </div>
              ) : null}
            </div>
          )}
          <div className="mt-5 flex items-center justify-between gap-3">
            <p className="hidden text-[11px] text-dim sm:block">Best kept under ~5,000 characters</p>
            <div className="flex gap-2">
              {busy ? (
                <Button variant="danger" onClick={() => stopAll(true)}>
                  Stop
                </Button>
              ) : null}
              <Button variant="primary" size="lg" loading={busy} disabled={busy} onClick={() => void doStream()}>
                Stream
              </Button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
