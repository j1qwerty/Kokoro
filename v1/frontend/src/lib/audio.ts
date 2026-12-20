/** Audio helpers: PCM16 decoding and gap-free chunk scheduling for streaming playback. */

/** Decode a base64 PCM16 (mono, 24 kHz) payload to a Float32 waveform. */
export function decodePcm16Base64(base64: string): Float32Array<ArrayBuffer> {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  const pcm = new Int16Array(bytes.buffer, 0, bytes.byteLength >> 1);
  const floats = new Float32Array(pcm.length);
  for (let i = 0; i < pcm.length; i++) floats[i] = pcm[i] / 32768;
  return floats;
}

/**
 * Schedules incoming PCM chunks back-to-back on an AudioContext so streaming
 * playback is gap-free. One instance per streaming run.
 */
export class StreamPlayer {
  private ctx: AudioContext;
  private nextTime = 0;
  private sources: AudioBufferSourceNode[] = [];
  private receivedSamples = 0;
  private closed = false;

  constructor(sampleRate: number) {
    this.ctx = new AudioContext({ sampleRate });
    void this.ctx.resume();
    this.nextTime = this.ctx.currentTime + 0.12; // small warm-up lead
  }

  /** Schedule one base64 PCM16 chunk; returns its duration in seconds. */
  feed(base64Pcm: string, sampleRate: number): number {
    if (this.closed) return 0;
    const floats = decodePcm16Base64(base64Pcm);
    const buffer = this.ctx.createBuffer(1, floats.length, sampleRate);
    buffer.copyToChannel(floats, 0);
    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(this.ctx.destination);
    // Never schedule in the past; keeps playback continuous under jitter.
    const at = Math.max(this.nextTime, this.ctx.currentTime + 0.01);
    source.start(at);
    this.nextTime = at + buffer.duration;
    this.sources.push(source);
    this.receivedSamples += floats.length;
    return buffer.duration;
  }

  /** Seconds of audio received so far. */
  get bufferedSeconds(): number {
    return this.receivedSamples / this.ctx.sampleRate;
  }

  stop(): void {
    if (this.closed) return;
    this.closed = true;
    for (const source of this.sources) {
      try {
        source.stop();
      } catch {
        /* already ended */
      }
      source.disconnect();
    }
    this.sources = [];
    void this.ctx.close();
  }
}
