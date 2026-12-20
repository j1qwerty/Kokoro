/** Stream tab: chunked synthesis with live audio playback as chunks arrive. */

import { useEffect, useRef, useState } from "react";
import * as api from "../api";
import type { Run } from "../types";
import { StreamPlayer } from "../lib/audio";
import AudioPlayer from "./AudioPlayer";
import { Badge, Button, formatDuration, Icon, Panel } from "./ui";

interface Props {
  text: string;
  voice: string;
  speed: number;
  device: string;
  onGenerated: () => void;
  toast: (kind: "success" | "error" | "info", message: string) => void;
}

export default function StreamTab({ text, voice, speed, device, onGenerated, toast }: Props) {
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
      // Keep the player alive briefly so the tail of the audio still plays.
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
    <div className="space-y-4">
      <Panel
        title="Live stream"
        actions={
          busy ? (
            <span className="flex items-center gap-2 text-xs text-flame-400">
              <span className="animate-pulse-dot inline-block h-1.5 w-1.5 rounded-full bg-flame-400" />
              streaming…
            </span>
          ) : null
        }
      >
        {result ? (
          <div className="space-y-3">
            <AudioPlayer src={result.audio_url} downloadUrl={result.download_url} />
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge tone="flame">{result.voice}</Badge>
              <Badge tone="green">{formatDuration(result.duration_s)}</Badge>
              <Badge>{chunks} chunks</Badge>
              <a
                href={result.download_url}
                className="ml-auto inline-flex items-center gap-1.5 text-xs text-zinc-400 transition-colors hover:text-flame-300"
              >
                <Icon name="download" className="h-3.5 w-3.5" /> {result.filename}
              </a>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex h-24 flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-ink-600 bg-ink-850/60 text-center">
              <Icon name="wave" className="h-6 w-6 text-zinc-600" />
              <p className="text-xs text-zinc-500">
                {busy
                  ? `Playing ${formatDuration(buffered)} of audio across ${chunks} chunks…`
                  : "Audio plays here chunk-by-chunk while it is generated"}
              </p>
            </div>
            {busy ? (
              <div className="h-1.5 overflow-hidden rounded-full bg-ink-700">
                <div
                  className="h-full rounded-full bg-flame-500 transition-all duration-300"
                  style={{ width: `${Math.min(100, (buffered / 60) * 100)}%` }}
                  title="Buffered audio (scaled to 60s)"
                />
              </div>
            ) : null}
          </div>
        )}
        <div className="mt-4 flex items-center justify-between gap-3">
          <p className="text-[11px] text-zinc-600">
            Streaming plays chunks as they arrive — best kept under ~5,000 characters.
          </p>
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
      </Panel>
    </div>
  );
}
