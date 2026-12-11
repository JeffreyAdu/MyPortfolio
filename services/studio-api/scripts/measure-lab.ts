/**
 * M1 measurement harness. Drives /studio-lab in installed Chrome (headed, real
 * GPU and audio device) against the local Worker, then writes a JSON report.
 *
 *   npm run measure -- [--llm mock|anthropic|openai] [--tts mock|cartesia] [--runs 5] [--headless]
 *
 * Needs `astro dev` on :4321 and `wrangler dev` on :8787.
 */
import "./assert-tls.ts";
import { chromium } from "playwright-core";
import { mkdirSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const arg = (name: string, def: string) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1]! : def;
};
const llm = arg("llm", "mock");
const tts = arg("tts", "mock");
const runs = Number(arg("runs", "5"));
const headless = process.argv.includes("--headless");
const here = dirname(fileURLToPath(import.meta.url));
const outDir = join(here, "..", "measurements");
mkdirSync(join(outDir, "raw"), { recursive: true });

const QUESTIONS = ["Tell me about Learnly", "What is ClauseGuard?", "Tell me about DriveMate", "What did you build for Jarvis?", "Tell me about Podcast Flow"];

const browser = await chromium.launch({ channel: "chrome", headless, args: ["--autoplay-policy=no-user-gesture-required"] });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const consoleErrors: string[] = [];
page.on("console", (m) => m.type() === "error" && consoleErrors.push(m.text()));
page.on("pageerror", (e) => consoleErrors.push(String(e)));

const t0 = Date.now();
await page.goto("http://localhost:4321/studio-lab/");
await page.waitForFunction(() => window.__studioLab?.ready, null, { timeout: 30_000 });
const loadMs = Date.now() - t0;
await page.selectOption("#llm", llm);
await page.selectOption("#tts", tts);

const idle = (ms = 30_000) => page.waitForFunction(() => ["idle", "error", "interrupted"].includes(window.__studioLab.state().conversation.phase), null, { timeout: ms });

// 0. warm-up (cold Worker isolate, JIT, first AudioContext use): excluded from stats
await page.evaluate(() => window.__studioLab.ask("Hello"));
await page.waitForFunction(() => window.__studioLab.state().conversation.phase !== "idle");
await idle();

// 1. full turns
for (let i = 0; i < runs; i++) {
  await page.evaluate((q) => window.__studioLab.ask(q), QUESTIONS[i % QUESTIONS.length]!);
  await page.waitForFunction(() => window.__studioLab.state().conversation.phase !== "idle");
  await idle();
  if (i === 0) await page.screenshot({ path: join(outDir, "lab-after-turn.png") });
}

// 2. mid-speech screenshot + interruption
await page.evaluate(() => window.__studioLab.ask("Tell me about Learnly"));
await page.waitForFunction(() => window.__studioLab.state().conversation.phase === "speaking", null, { timeout: 20_000 });
await page.waitForTimeout(1200);
await page.screenshot({ path: join(outDir, "lab-speaking.png") });
await page.evaluate(() => window.__studioLab.interrupt());
await page.waitForTimeout(2500); // let any late server events arrive and be counted
const turnRes = await fetch("http://127.0.0.1:8787/debug/turns");
const serverTurns = (await turnRes.json()) as { aborted: boolean; activityAfterAbortMs: number | null; abortedAt: number | null; endedAt: number | null; ttsChars: number }[];
const lastServer = serverTurns[serverTurns.length - 1]!;

// 3. activity: sampler and Rive rendering stop when the scene is inactive
const activity = await page.evaluate(async () => {
  const lab = window.__studioLab;
  const before = { sampler: lab.samplerRunning(), rendering: lab.riveRendering() };
  lab.setActive(false);
  await new Promise((r) => setTimeout(r, 300));
  const inactive = { sampler: lab.samplerRunning(), rendering: lab.riveRendering() };
  lab.setActive(true);
  await new Promise((r) => setTimeout(r, 300));
  return { before, inactive, after: { sampler: lab.samplerRunning(), rendering: lab.riveRendering() } };
});

// 4. inactive during a turn aborts the turn
await page.evaluate(() => window.__studioLab.ask("What is ClauseGuard?"));
await page.waitForFunction(() => window.__studioLab.state().conversation.phase === "speaking", null, { timeout: 20_000 });
await page.evaluate(() => window.__studioLab.setActive(false));
await page.waitForTimeout(300);
const inactivePhase = await page.evaluate(() => window.__studioLab.state().conversation.phase);
await page.evaluate(() => window.__studioLab.setActive(true));

const data = await page.evaluate(() => ({ turns: window.__studioLab.turns, session: window.__studioLab.session }));
const nav = await page.evaluate(() =>
  performance.getEntriesByType("resource").map((r) => {
    const e = r as PerformanceResourceTiming;
    return { name: e.name.split("?")[0]!.split("/").slice(-1)[0]!, transfer: e.transferSize, decoded: e.decodedBodySize };
  }).filter((r) => /\.(wasm|riv)$|rive|main/.test(r.name)),
);
await browser.close();

const full = data.turns.slice(1, runs + 1);
const pct = (a: number[], p: number) => {
  const s = a.filter((x) => Number.isFinite(x)).sort((x, y) => x - y);
  return s.length ? s[Math.min(s.length - 1, Math.floor((p / 100) * s.length))]! : null;
};
const all = (k: (t: (typeof full)[number]) => number[]) => full.flatMap(k);
const interruptTurn = data.turns[runs + 1]!;
const report = {
  when: new Date().toISOString(),
  config: { llm, tts, runs, headless, browser: "chrome (installed)", platform: process.platform },
  loadToRiveReadyMs: loadMs,
  firstAudibleMs: { values: full.map((t) => Math.round(t.firstAudibleMs ?? NaN)), p50: pct(full.map((t) => t.firstAudibleMs ?? NaN), 50) },
  /** Browser-side share: first audible minus server first audio byte (network + decode + scheduling lead + output latency). */
  clientOverheadMs: pct(full.map((t) => (t.firstAudibleMs ?? NaN) - (t.server.first_audio ?? NaN)), 50),
  server: {
    llmTtftMs: pct(full.map((t) => t.server.llm_ttft ?? NaN), 50),
    firstSegmentMs: pct(full.map((t) => t.server.first_segment ?? NaN), 50),
    ttsTtfbMs: pct(full.map((t) => t.server.tts_ttfb_0 ?? NaN), 50),
    firstAudioMs: pct(full.map((t) => t.server.first_audio ?? NaN), 50),
  },
  visemeWriteLagMs: { n: all((t) => t.visemeLagMs).length, p50: pct(all((t) => t.visemeLagMs), 50), p95: pct(all((t) => t.visemeLagMs), 95), max: Math.max(...all((t) => t.visemeLagMs)) },
  fpsWhileSpeaking: { n: all((t) => t.fps).length, min: Math.min(...all((t) => t.fps)), p5: pct(all((t) => t.fps), 5), p50: pct(all((t) => t.fps), 50) },
  audio: { underruns: full.reduce((n, t) => n + t.underruns, 0), interSegmentGapsMs: full.flatMap((t) => t.interSegmentGapsMs) },
  segments: { accepted: full.reduce((n, t) => n + t.segments, 0), rejected: full.reduce((n, t) => n + t.rejected, 0), dropped: full.flatMap((t) => t.dropped) },
  cancellation: {
    clientStopLatencyMs: interruptTurn.stopLatencyMs,
    clientEventsAfterInterrupt: interruptTurn.eventsAfterInterrupt,
    serverAborted: lastServer.aborted,
    serverEndedAfterAbortMs: lastServer.endedAt && lastServer.abortedAt ? lastServer.endedAt - lastServer.abortedAt : null,
    serverProviderActivityAfterAbortMs: lastServer.activityAfterAbortMs,
    serverTtsCharsBilled: lastServer.ttsChars,
  },
  activity: { ...activity, phaseAfterGoingInactiveMidTurn: inactivePhase },
  usage: full.map((t) => t.usage),
  resources: nav,
  consoleErrors,
};
const stamp = report.when.replace(/[:.]/g, "-");
writeFileSync(join(outDir, "raw", `${stamp}-${llm}-${tts}.json`), JSON.stringify({ report, turns: data.turns }, null, 1));
writeFileSync(join(outDir, `latest-${llm}-${tts}.json`), JSON.stringify(report, null, 1));
console.log(JSON.stringify(report, null, 1));
