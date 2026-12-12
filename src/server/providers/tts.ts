/**
 * Per-segment TTS. Providers call `emit` with base64 f32le mono PCM and with
 * word/phoneme timings (seconds from the segment's first sample), in arrival order.
 */
import "server-only";

export type TtsOut =
  | { kind: "audio"; pcm: string; sampleRate: number }
  | { kind: "words"; words: string[]; start: number[]; end: number[] }
  | { kind: "phonemes"; phonemes: string[]; start: number[]; end: number[] };

export interface TtsProvider {
  name: string;
  synthesize(text: string, signal: AbortSignal, emit: (o: TtsOut) => void): Promise<void>;
}

export const SAMPLE_RATE = 24000;

export interface TtsConfig {
  /** "cartesia" or "mock". Anything else, or a missing key or voice, uses the mock. */
  provider: string;
  cartesiaKey?: string | undefined;
  voiceId?: string | undefined;
  mockTtfbMs: number;
}

export function ttsProvider(cfg: TtsConfig): TtsProvider {
  if (cfg.provider === "cartesia" && cfg.cartesiaKey && cfg.voiceId) return cartesia(cfg.cartesiaKey, cfg.voiceId);
  return mockTts(cfg.mockTtfbMs);
}

export const CARTESIA_VERSION = "2026-08-14";

/** Cartesia SSE. Request/event shapes per docs (TECHNICAL_RESEARCH.md §4.1); unmeasured until a key exists. */
function cartesia(key: string, voiceId: string): TtsProvider {
  return {
    name: "cartesia",
    async synthesize(text, signal, emit) {
      const res = await fetch("https://api.cartesia.ai/tts/sse", {
        method: "POST",
        signal,
        headers: { Authorization: `Bearer ${key}`, "Cartesia-Version": CARTESIA_VERSION, "Content-Type": "application/json" },
        body: JSON.stringify({
          model_id: "sonic-3.6",
          transcript: text,
          voice: { mode: "id", id: voiceId },
          language: "en",
          output_format: { container: "raw", encoding: "pcm_f32le", sample_rate: SAMPLE_RATE },
          add_timestamps: true,
          add_phoneme_timestamps: true,
        }),
      });
      if (!res.ok || !res.body) throw new Error(`cartesia ${res.status}: ${(await res.text()).slice(0, 200)}`);
      const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
      let buf = "";
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += value;
        let i: number;
        while ((i = buf.indexOf("\n\n")) >= 0) {
          const block = buf.slice(0, i);
          buf = buf.slice(i + 2);
          const data = block.split("\n").filter((l) => l.startsWith("data:")).map((l) => l.slice(5).trim()).join("");
          if (!data) continue;
          const ev = JSON.parse(data) as Record<string, any>;
          if (ev.type === "chunk" && ev.data) emit({ kind: "audio", pcm: ev.data, sampleRate: SAMPLE_RATE });
          else if (ev.type === "timestamps" && ev.word_timestamps) emit({ kind: "words", ...ev.word_timestamps });
          else if (ev.type === "phoneme_timestamps" && ev.phoneme_timestamps) emit({ kind: "phonemes", ...ev.phoneme_timestamps });
          else if (ev.type === "error") throw new Error(`cartesia: ${ev.error ?? data}`);
          else if (ev.type === "done") return;
        }
      }
    },
  };
}

// ── mock ────────────────────────────────────────────────────────────────────

const DIGRAPHS: [RegExp, string][] = [
  [/^th/, "θ"], [/^sh/, "ʃ"], [/^ch/, "tʃ"], [/^ng/, "ŋ"], [/^ee/, "i"], [/^oo/, "u"], [/^ai/, "eɪ"], [/^ow/, "aʊ"], [/^oa/, "oʊ"],
];
const LETTER: Record<string, string> = {
  a: "æ", b: "b", c: "k", d: "d", e: "ɛ", f: "f", g: "ɡ", h: "h", i: "ɪ", j: "dʒ", k: "k", l: "l", m: "m",
  n: "n", o: "ɑ", p: "p", q: "k", r: "ɹ", s: "s", t: "t", u: "ʌ", v: "v", w: "w", x: "s", y: "j", z: "z",
};
const VOWEL = /[æɛɪɑʌiuaeoʊ]/;

/** Crude grapheme → IPA so the mock exercises the same viseme mapping as Cartesia. */
export function mockPhonemes(word: string): string[] {
  const out: string[] = [];
  let w = word.toLowerCase().replace(/[^a-z]/g, "");
  while (w) {
    const d = DIGRAPHS.find(([re]) => re.test(w));
    if (d) { out.push(d[1]); w = w.slice(2); continue; }
    const ch = w[0]!;
    if (!(w.length === 1 && ch === "e" && out.length > 1) && LETTER[ch]) out.push(LETTER[ch]); // silent final e
    w = w.slice(1);
  }
  return out;
}

/**
 * Synthesises a buzz whose bursts start exactly at each phoneme's timestamp,
 * so audio onsets and cue times share one truth for offset tests. Streams in
 * 100 ms chunks, faster than real time, after `ttfbMs`, like a real service.
 */
function mockTts(ttfbMs: number): TtsProvider {
  return {
    name: "mock",
    async synthesize(text, signal, emit) {
      const words = text.split(/\s+/).filter(Boolean);
      const W = { words: [] as string[], start: [] as number[], end: [] as number[] };
      const P = { phonemes: [] as string[], start: [] as number[], end: [] as number[] };
      let t = 0.05;
      for (const word of words) {
        const ph = mockPhonemes(word);
        W.words.push(word); W.start.push(t);
        for (const p of ph) {
          const d = VOWEL.test(p) ? 0.11 : 0.07;
          P.phonemes.push(p); P.start.push(t); P.end.push(t + d);
          t += d;
        }
        W.end.push(t);
        t += /[.!?]$/.test(word) ? 0.28 : /[,;:]$/.test(word) ? 0.16 : 0.05;
      }
      const total = t + 0.05;
      const n = Math.ceil(total * SAMPLE_RATE);
      const pcm = new Float32Array(n);
      for (let k = 0; k < P.phonemes.length; k++) {
        const s0 = Math.round(P.start[k]! * SAMPLE_RATE), s1 = Math.round(P.end[k]! * SAMPLE_RATE);
        const voiced = VOWEL.test(P.phonemes[k]!);
        const silentClosure = /^[mbp]$/.test(P.phonemes[k]!);
        for (let s = s0; s < s1 && s < n; s++) {
          const x = (s - s0) / SAMPLE_RATE;
          const env = Math.min(1, x / 0.005) * Math.min(1, (s1 - s) / SAMPLE_RATE / 0.01);
          const v = voiced
            ? 0.22 * (Math.sin(2 * Math.PI * 150 * x) + 0.5 * Math.sin(2 * Math.PI * 300 * x) + 0.25 * Math.sin(2 * Math.PI * 450 * x))
            : silentClosure ? 0.02 * Math.sin(2 * Math.PI * 120 * x) : 0.06 * (Math.random() * 2 - 1);
          pcm[s] = v * env;
        }
      }

      const sleep = (ms: number) => new Promise<void>((res, rej) => {
        const id = setTimeout(res, ms);
        signal.addEventListener("abort", () => (clearTimeout(id), rej(signal.reason)), { once: true });
      });
      await sleep(ttfbMs);
      const chunk = Math.round(0.1 * SAMPLE_RATE);
      let wSent = 0, pSent = 0;
      for (let off = 0; off < n; off += chunk) {
        const end = Math.min(n, off + chunk);
        emit({ kind: "audio", pcm: b64(pcm.subarray(off, end)), sampleRate: SAMPLE_RATE });
        // timings arrive after the audio they describe, as the design must tolerate
        const until = end / SAMPLE_RATE;
        const wTo = W.start.findIndex((s) => s >= until), pTo = P.start.findIndex((s) => s >= until);
        const wEnd = wTo < 0 ? W.words.length : wTo, pEnd = pTo < 0 ? P.phonemes.length : pTo;
        if (wEnd > wSent) emit({ kind: "words", words: W.words.slice(wSent, wEnd), start: W.start.slice(wSent, wEnd), end: W.end.slice(wSent, wEnd) });
        if (pEnd > pSent) emit({ kind: "phonemes", phonemes: P.phonemes.slice(pSent, pEnd), start: P.start.slice(pSent, pEnd), end: P.end.slice(pSent, pEnd) });
        wSent = wEnd; pSent = pEnd;
        await sleep(25); // 100 ms of audio every 25 ms ≈ 4× real time
      }
    },
  };
}

export function b64(f: Float32Array): string {
  const bytes = new Uint8Array(f.buffer, f.byteOffset, f.byteLength);
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
