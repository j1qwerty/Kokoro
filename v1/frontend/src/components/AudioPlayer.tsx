/** Waveform audio player with champagne-gold bars, seek and download. */

import { useCallback, useEffect, useRef, useState } from "react";
import { formatDuration, Icon, Spinner } from "./ui";

interface Props {
  src: string;
  downloadUrl?: string;
  autoPlay?: boolean;
  compact?: boolean;
}

export default function AudioPlayer({ src, downloadUrl, autoPlay = false, compact = false }: Props) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const bufferRef = useRef<AudioBuffer | null>(null);
  const ctxRef = useRef<AudioContext | null>(null);
  const sourceRef = useRef<AudioBufferSourceNode | null>(null);
  const rafRef = useRef<number | null>(null);
  const startedAtRef = useRef(0);
  const offsetRef = useRef(0);
  const themeRef = useRef<"light" | "dark">("light");

  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [playing, setPlaying] = useState(false);
  const [position, setPosition] = useState(0);
  const [duration, setDuration] = useState(0);
  const [errorMessage, setErrorMessage] = useState("");

  useEffect(() => {
    themeRef.current = document.documentElement.dataset.theme === "dark" ? "dark" : "light";
  });

  /* ------------------------------------------------------------- load */

  useEffect(() => {
    let cancelled = false;
    bufferRef.current = null;
    sourceRef.current?.stop();
    setState("loading");
    setPlaying(false);
    setPosition(0);
    setDuration(0);

    (async () => {
      try {
        const res = await fetch(src);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const bytes = await res.arrayBuffer();
        if (cancelled) return;
        ctxRef.current ??= new AudioContext();
        const ctx = ctxRef.current;
        const buffer = await ctx.decodeAudioData(bytes);
        if (cancelled) return;
        bufferRef.current = buffer;
        setDuration(buffer.duration);
        setState("ready");
        if (autoPlay) void playFrom(0);
      } catch (err) {
        if (cancelled) return;
        setState("error");
        setErrorMessage(err instanceof Error ? err.message : "Failed to load audio");
      }
    })();

    return () => {
      cancelled = true;
      stopPlayback();
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [src]);

  /* ------------------------------------------------------------ draw */

  const draw = useCallback(
    (progress: number) => {
      const canvas = canvasRef.current;
      const buffer = bufferRef.current;
      if (!canvas || !buffer) return;
      const parentWidth = canvas.parentElement?.clientWidth ?? canvas.clientWidth;
      const dpr = window.devicePixelRatio || 1;
      const w = Math.max(parentWidth, 50);
      const h = compact ? 34 : 52;
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
        canvas.style.width = `${w}px`;
        canvas.style.height = `${h}px`;
      }
      const g = canvas.getContext("2d");
      if (!g) return;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, w, h);

      const dark = themeRef.current === "dark";
      const data = buffer.getChannelData(0);
      const barW = 2;
      const gap = 2;
      const bars = Math.max(Math.floor(w / (barW + gap)), 16);
      const step = Math.floor(data.length / bars) || 1;
      const sampleStride = Math.max(1, Math.floor(step / 64));
      const progressBars = Math.floor(progress * bars);
      const idleColor = dark ? "rgba(201,168,106,0.22)" : "rgba(92,70,42,0.18)";
      for (let i = 0; i < bars; i++) {
        let min = 1;
        let max = -1;
        const start = i * step;
        const end = Math.min(start + step, data.length);
        for (let j = start; j < end; j += sampleStride) {
          const v = data[j] ?? 0;
          if (v < min) min = v;
          if (v > max) max = v;
        }
        if (min > max) min = max = 0;
        const yTop = ((1 - max) * h) / 2;
        const yBottom = ((1 - min) * h) / 2;
        // Played bars in metallic gold; idle bars as faint warm hairlines.
        g.fillStyle = i <= progressBars ? (dark ? "#c9a86a" : "#a4804c") : idleColor;
        g.fillRect(i * (barW + gap), yTop, barW, Math.max(yBottom - yTop, 1.2));
      }
    },
    [compact],
  );

  useEffect(() => {
    if (state === "ready") draw(position / (duration || 1));
  }, [state, position, duration, draw]);

  /* ---------------------------------------------------------- playback */

  const stopPlayback = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (sourceRef.current) {
      try {
        sourceRef.current.stop();
      } catch {
        /* already stopped */
      }
      sourceRef.current.disconnect();
      sourceRef.current = null;
    }
  }, []);

  const playFrom = useCallback(
    async (offset: number) => {
      const buffer = bufferRef.current;
      const ctx = ctxRef.current;
      if (!buffer || !ctx) return;
      stopPlayback();
      await ctx.resume();
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.connect(ctx.destination);
      source.onended = () => {
        if (sourceRef.current === source) {
          setPlaying(false);
          offsetRef.current = 0;
          setPosition(0);
          stopPlayback();
        }
      };
      source.start(0, offset);
      sourceRef.current = source;
      startedAtRef.current = ctx.currentTime - offset;
      offsetRef.current = offset;
      setPlaying(true);

      const tick = () => {
        const current = ctx.currentTime - startedAtRef.current;
        setPosition(Math.min(Math.max(current, 0), buffer.duration));
        rafRef.current = requestAnimationFrame(tick);
      };
      rafRef.current = requestAnimationFrame(tick);
    },
    [stopPlayback],
  );

  const togglePlay = useCallback(async () => {
    if (playing) {
      const ctx = ctxRef.current;
      const offset = ctx ? ctx.currentTime - startedAtRef.current : 0;
      stopPlayback();
      setPlaying(false);
      offsetRef.current = Math.min(Math.max(offset, 0), duration);
      setPosition(offsetRef.current);
    } else {
      await playFrom(position >= duration - 0.05 ? 0 : position);
    }
  }, [playing, duration, position, playFrom, stopPlayback]);

  const seek = useCallback(
    (event: React.MouseEvent<HTMLDivElement>) => {
      if (state !== "ready") return;
      const rect = event.currentTarget.getBoundingClientRect();
      const fraction = Math.min(Math.max((event.clientX - rect.left) / rect.width, 0), 1);
      const target = fraction * duration;
      setPosition(target);
      offsetRef.current = target;
      if (playing) void playFrom(target);
      else draw(fraction);
    },
    [state, duration, playing, playFrom, draw],
  );

  useEffect(() => () => stopPlayback(), [stopPlayback]);

  /* ------------------------------------------------------------- render */

  if (state === "loading") {
    return (
      <div className="flex h-14 items-center justify-center gap-2 rounded-2xl border border-line bg-surface2 text-xs text-dim">
        <Spinner /> Loading audio…
      </div>
    );
  }

  if (state === "error") {
    return (
      <div className="rounded-2xl border border-danger/30 bg-danger/5 px-3 py-2.5 text-xs text-danger">
        Audio unavailable: {errorMessage}
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-line bg-surface2 p-3">
      <div className="flex items-center gap-3">
        <button
          onClick={() => void togglePlay()}
          className="btn-gold flex h-10 w-10 shrink-0 items-center justify-center rounded-full !p-0"
          aria-label={playing ? "Pause" : "Play"}
        >
          <Icon name={playing ? "pause" : "play"} className="h-4 w-4" />
        </button>
        <div className="min-w-0 flex-1 cursor-pointer py-1" onClick={seek} title="Click to seek">
          <canvas ref={canvasRef} className="block w-full rounded-md" />
        </div>
        <span className="shrink-0 font-mono text-[11px] tabular-nums text-dim">
          {formatDuration(position)} / {formatDuration(duration)}
        </span>
        {downloadUrl ? (
          <a
            href={downloadUrl}
            className="shrink-0 rounded-lg p-1.5 text-dim transition-colors duration-200 hover:bg-surface hover:text-gold"
            title="Download WAV"
          >
            <Icon name="download" />
          </a>
        ) : null}
      </div>
    </div>
  );
}
