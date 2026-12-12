/**
 * Answers the Cartesia unknowns in TECHNICAL_RESEARCH.md §4.5 with a real key:
 * time to first chunk, whether timestamps arrive before or after their audio,
 * the zero point of phoneme times vs the first audible sample, and cancel cost.
 *
 *   CARTESIA_API_KEY=… CARTESIA_VOICE_ID=… node scripts/measure-cartesia.ts [--runs 5]
 * (or put both in .dev.vars; this script reads it)
 */
import "../assert-tls.ts";
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const vars = join(here, "..", ".dev.vars");
if (existsSync(vars)) for (const l of readFileSync(vars, "utf8").split(/\r?\n/)) {
  const m = /^([A-Z_]+)=(.*)$/.exec(l.trim());
  if (m && m[2] && !process.env[m[1]!]) process.env[m[1]!] = m[2];
}
const key = process.env.CARTESIA_API_KEY, voice = process.env.CARTESIA_VOICE_ID;
if (!key || !voice) { console.error("CARTESIA_API_KEY and CARTESIA_VOICE_ID required"); process.exit(2); }
const runs = Number(process.argv[process.argv.indexOf("--runs") + 1]) || 5;
const SR = 24000;
const TEXTS = [
  "Learnly AI is one of mine. It turns course material into quizzes, grading and personalised practice.",
  "Maybe. But before we build anything, let me show you the problem it solved.",
  "ClauseGuard reads contracts and flags the clauses worth a second look.",
];

async function once(text: string, cancelAfterMs?: number) {
  const ac = new AbortController();
  const t0 = performance.now();
  const res = await fetch("https://api.cartesia.ai/tts/sse", {
    method: "POST", signal: ac.signal,
    headers: { Authorization: `Bearer ${key}`, "Cartesia-Version": "2026-08-14", "Content-Type": "application/json" },
    body: JSON.stringify({
      model_id: "sonic-3.6", transcript: text, voice: { mode: "id", id: voice }, language: "en",
      output_format: { container: "raw", encoding: "pcm_f32le", sample_rate: SR }, add_timestamps: true, add_phoneme_timestamps: true,
    }),
  });
  if (!res.ok || !res.body) throw new Error(`${res.status} ${await res.text()}`);
  const order: string[] = [];
  const pcm: number[] = [];
  let firstChunkMs: number | null = null, samples = 0;
  let firstPhoneme: number | null = null, lastWordEnd = 0;
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  if (cancelAfterMs) setTimeout(() => ac.abort(), cancelAfterMs);
  let buf = "";
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buf += value;
      let i: number;
      while ((i = buf.indexOf("\n\n")) >= 0) {
        const data = buf.slice(0, i).split("\n").filter((l) => l.startsWith("data:")).map((l) => l.slice(5).trim()).join("");
        buf = buf.slice(i + 2);
        if (!data) continue;
        const ev = JSON.parse(data);
        order.push(`${ev.type}@${(samples / SR).toFixed(2)}`);
        if (ev.type === "chunk" && ev.data) {
          firstChunkMs ??= performance.now() - t0;
          const f = new Float32Array(Buffer.from(ev.data, "base64").buffer.slice(0));
          samples += f.length;
          if (pcm.length < SR * 2) pcm.push(...f.subarray(0, SR * 2 - pcm.length));
        } else if (ev.type === "phoneme_timestamps") firstPhoneme ??= ev.phoneme_timestamps?.start?.[0] ?? null;
        else if (ev.type === "timestamps") lastWordEnd = Math.max(lastWordEnd, ...(ev.word_timestamps?.end ?? [0]));
      }
    }
  } catch (e) { if (!ac.signal.aborted) throw e; }
  const firstAudible = pcm.findIndex((x) => Math.abs(x) > 0.01) / SR;
  return {
    chars: text.length, firstChunkMs, totalMs: performance.now() - t0, audioSeconds: samples / SR,
    firstPhonemeStart: firstPhoneme, firstAudibleSample: firstAudible,
    /** + means phoneme times are later than the first audible sample. */
    zeroPointOffsetMs: firstPhoneme == null ? null : Math.round((firstPhoneme - firstAudible) * 1000),
    lastWordEndVsAudio: lastWordEnd - samples / SR,
    eventOrder: order.slice(0, 30),
    cancelled: !!cancelAfterMs,
  };
}

const results = [];
for (let r = 0; r < runs; r++) results.push(await once(TEXTS[r % TEXTS.length]!));
results.push(await once(TEXTS[0]!, 400));
const out = join(here, "..", "measurements");
mkdirSync(out, { recursive: true });
writeFileSync(join(out, "latest-cartesia.json"), JSON.stringify({ when: new Date().toISOString(), results }, null, 1));
console.log(JSON.stringify(results.map(({ eventOrder, ...r }) => r), null, 1));
