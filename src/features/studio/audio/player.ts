/**
 * Streaming PCM player. Owns the AudioContext, and its clock is the single
 * source of timing for lip sync, captions and gestures.
 *
 * Chunks are scheduled back to back as AudioBufferSourceNodes. Each segment
 * records the context time of its first sample; everything else is expressed
 * relative to that. Under-runs (a chunk arriving after the previous one ended)
 * are counted and measured, as are gaps between segments.
 */

export interface SegmentClock {
  index: number;
  /** AudioContext time the first sample of this segment plays. */
  start: number;
  /** AudioContext time the last scheduled sample ends. */
  end: number;
  ended: boolean;
}

export interface PlayerMetrics {
  underruns: number;
  underrunSeconds: number;
  /** Silence between the end of segment i-1 and the start of segment i, seconds. */
  interSegmentGaps: number[];
  /** performance.now() when the first sample of the turn became audible (estimated). */
  firstAudibleAt: number | null;
  stopLatencyMs: number | null;
}

type Listener = (ev: { type: "segmentstart" | "segmentend" | "drained"; index: number }) => void;

export class AudioPlayer {
  readonly ctx: AudioContext;
  private gain: GainNode;
  private segments = new Map<number, SegmentClock>();
  private sources = new Set<AudioBufferSourceNode>();
  private cursor = 0; // context time the next chunk should start
  private lead: number;
  private listeners = new Set<Listener>();
  private lastSegmentEnd: number | null = null;
  metrics: PlayerMetrics = { underruns: 0, underrunSeconds: 0, interSegmentGaps: [], firstAudibleAt: null, stopLatencyMs: null };

  constructor(opts: { lead?: number; ctx?: AudioContext } = {}) {
    this.ctx = opts.ctx ?? new AudioContext({ latencyHint: "interactive" });
    this.gain = this.ctx.createGain();
    this.gain.connect(this.ctx.destination);
    this.lead = opts.lead ?? 0.06;
  }

  /** Must be called from a user gesture at least once (autoplay policy). */
  async unlock(): Promise<void> {
    if (this.ctx.state !== "running") await this.ctx.resume();
  }

  /** Output latency estimate in seconds (browser-reported when available). */
  get outputLatency(): number {
    const c = this.ctx as AudioContext & { outputLatency?: number };
    return (c.outputLatency && c.outputLatency > 0 ? c.outputLatency : 0) + (this.ctx.baseLatency || 0);
  }

  /** Current audible time on the context clock (what the listener hears now). */
  audibleTime(): number {
    return this.ctx.currentTime - this.outputLatency;
  }

  on(l: Listener): () => void {
    this.listeners.add(l);
    return () => this.listeners.delete(l);
  }

  newTurn(): void {
    this.segments.clear();
    this.lastSegmentEnd = null;
    this.metrics = { underruns: 0, underrunSeconds: 0, interSegmentGaps: [], firstAudibleAt: null, stopLatencyMs: null };
    this.gain.gain.cancelScheduledValues(this.ctx.currentTime);
    this.gain.gain.setValueAtTime(1, this.ctx.currentTime);
  }

  segment(index: number): SegmentClock | undefined {
    return this.segments.get(index);
  }

  /** Schedule mono float PCM for a segment. Returns the context time it starts. */
  push(index: number, pcm: Float32Array, sampleRate: number): number {
    const buffer = this.ctx.createBuffer(1, pcm.length, sampleRate);
    buffer.copyToChannel(pcm as Float32Array<ArrayBuffer>, 0);
    const now = this.ctx.currentTime;
    let seg = this.segments.get(index);
    let startAt: number;
    if (!seg) {
      startAt = Math.max(now + this.lead, this.cursor);
      if (this.lastSegmentEnd !== null) this.metrics.interSegmentGaps.push(Math.max(0, startAt - this.lastSegmentEnd));
      seg = { index, start: startAt, end: startAt, ended: false };
      this.segments.set(index, seg);
      this.emitAt(startAt, { type: "segmentstart", index });
      if (this.metrics.firstAudibleAt === null) this.metrics.firstAudibleAt = this.contextToPerf(startAt);
    } else {
      if (seg.end < now + 0.005) {
        // under-run: the previous chunk already finished playing
        this.metrics.underruns++;
        this.metrics.underrunSeconds += now + this.lead - seg.end;
        startAt = now + this.lead;
        // shift the segment origin so cue times stay aligned with the audio content
        seg.start += startAt - seg.end;
      } else startAt = seg.end;
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    src.connect(this.gain);
    src.start(startAt);
    this.sources.add(src);
    src.onended = () => this.sources.delete(src);
    seg.end = startAt + buffer.duration;
    this.cursor = seg.end;
    return startAt;
  }

  /** Mark a segment complete; emits segmentend when its audio has played. */
  endSegment(index: number): void {
    const seg = this.segments.get(index);
    if (!seg) return;
    this.lastSegmentEnd = seg.end;
    this.emitAt(seg.end, { type: "segmentend", index }, () => (seg.ended = true));
  }

  /** Fire `drained` after everything scheduled so far has played. */
  finishTurn(): void {
    this.emitAt(Math.max(this.cursor, this.ctx.currentTime), { type: "drained", index: -1 });
  }

  /** Interrupt: ramp to silence in 30 ms and stop every source. */
  stop(): void {
    const t0 = performance.now();
    const now = this.ctx.currentTime;
    this.gain.gain.cancelScheduledValues(now);
    this.gain.gain.setValueAtTime(this.gain.gain.value, now);
    this.gain.gain.linearRampToValueAtTime(0, now + 0.03);
    for (const s of this.sources) {
      try {
        s.stop(now + 0.035);
      } catch {
        /* already stopped */
      }
    }
    this.sources.clear();
    this.cursor = now;
    for (const t of this.timers) clearTimeout(t);
    this.timers.clear();
    this.metrics.stopLatencyMs = performance.now() - t0 + 30 + this.outputLatency * 1000;
  }

  get playing(): boolean {
    return this.cursor > this.ctx.currentTime;
  }

  private timers = new Set<ReturnType<typeof setTimeout>>();

  /** Schedule a JS callback for a context time (event emission, not timing-critical). */
  private emitAt(ctxTime: number, ev: Parameters<Listener>[0], before?: () => void) {
    const ms = Math.max(0, (ctxTime - this.ctx.currentTime) * 1000);
    const t = setTimeout(() => {
      this.timers.delete(t);
      before?.();
      for (const l of this.listeners) l(ev);
    }, ms);
    this.timers.add(t);
  }

  /**
   * Map a context time to the performance.now() at which it is *heard*.
   * getOutputTimestamp() pairs the context time currently leaving the output
   * device with its performance time, so output latency is already included.
   */
  contextToPerf(ctxTime: number): number {
    const ts = this.ctx.getOutputTimestamp?.();
    if (ts && ts.contextTime !== undefined && ts.performanceTime !== undefined && ts.performanceTime > 0) {
      return ts.performanceTime + (ctxTime - ts.contextTime) * 1000;
    }
    return performance.now() + (ctxTime - this.ctx.currentTime + this.outputLatency) * 1000;
  }

  /** Context time being heard right now, preferring getOutputTimestamp. */
  heardTime(): number {
    const ts = this.ctx.getOutputTimestamp?.();
    if (ts && ts.contextTime !== undefined && ts.performanceTime !== undefined && ts.performanceTime > 0) {
      return ts.contextTime + (performance.now() - ts.performanceTime) / 1000;
    }
    return this.audibleTime();
  }
}

export function decodePcmF32(b64: string): Float32Array {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Float32Array(bytes.buffer, 0, bytes.byteLength >> 2);
}
