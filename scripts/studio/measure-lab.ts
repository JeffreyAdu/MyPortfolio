/**
 * Studio measurement harness (from M1). Drives the studio at the root in
 * installed Chrome, then writes a JSON report plus internal screenshots.
 * The root has no rig until artwork is approved, so the harness injects the
 * engine test fixture (tests/fixtures/rive). Headless by default so no window
 * opens on the desktop; pass --headed only when someone asked for an on-screen
 * run. Screenshots are internal inspection evidence: they go to
 * docs/studio/measurements/shots/ (gitignored) and are not published.
 *
 *   node scripts/studio/measure-lab.ts [--base http://localhost:4173] [--log ../preview.log] [--runs 5] [--headed]
 *
 * Needs the app running (`yarn build && yarn preview`, or `yarn dev`). Providers
 * are whatever the server is configured with; the labels come from the turn
 * events. Server-side cancellation is read from the content-free `turn_end`
 * log lines when --log points at the server's output.
 */
import "../assert-tls.ts";
import { chromium } from "playwright-core";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const arg = (name: string, def: string) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1]! : def;
};
const base = arg("base", "http://localhost:4173");
const logFile = arg("log", "");
const runs = Number(arg("runs", "5"));
const headless = !process.argv.includes("--headed");
const here = dirname(fileURLToPath(import.meta.url));
const outDir = join(here, "..", "..", "docs", "studio", "measurements");
mkdirSync(join(outDir, "raw"), { recursive: true });
const shots = join(outDir, "shots");
mkdirSync(shots, { recursive: true });

const QUESTIONS = ["Tell me about Learnly", "What is ClauseGuard?", "Tell me about DriveMate", "What did you build for Jarvis?", "Tell me about Podcast Flow"];

const fixture = readFileSync(join(here, "..", "..", "tests", "fixtures", "rive", "jeffrey-placeholder.riv"));
const browser = await chromium.launch({ channel: "chrome", headless, args: ["--autoplay-policy=no-user-gesture-required"] });
const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
await context.addInitScript(() => { (window as unknown as { __studioTestRig: string }).__studioTestRig = "/__test-fixtures/rig.riv"; });
await context.route("**/__test-fixtures/rig.riv", (route) => route.fulfill({ body: fixture, contentType: "application/octet-stream" }));
const page = await context.newPage();
const consoleErrors: string[] = [];
page.on("console", (m) => m.type() === "error" && consoleErrors.push(m.text()));
page.on("pageerror", (e) => consoleErrors.push(String(e)));

const t0 = Date.now();
await page.goto(`${base}/`);
await page.waitForFunction(() => window.__studio?.ready, null, { timeout: 30_000 });
const loadMs = Date.now() - t0;

const idle = (ms = 30_000) => page.waitForFunction(() => ["idle", "error", "interrupted"].includes(window.__studio.state().conversation.phase), null, { timeout: ms });

// 0. warm-up (cold Worker isolate, JIT, first AudioContext use): excluded from stats
await page.evaluate(() => window.__studio.ask("Hello"));
await page.waitForFunction(() => window.__studio.state().conversation.phase !== "idle");
await idle();

// 1. full turns
for (let i = 0; i < runs; i++) {
  await page.evaluate((q) => window.__studio.ask(q), QUESTIONS[i % QUESTIONS.length]!);
  await page.waitForFunction(() => window.__studio.state().conversation.phase !== "idle");
  await idle();
  if (i === 0) await page.screenshot({ path: join(shots, "after-turn.png") });
}

// 2. interruption mid-speech
await page.evaluate(() => window.__studio.ask("Tell me about Learnly"));
await page.waitForFunction(() => window.__studio.state().conversation.phase === "speaking", null, { timeout: 20_000 });
await page.waitForTimeout(1200);
await page.screenshot({ path: join(shots, "speaking.png") });
await page.evaluate(() => window.__studio.interrupt());
await page.waitForTimeout(2500); // let any late server events arrive and be counted
const turnEnds = logFile && existsSync(logFile)
  ? readFileSync(logFile, "utf8").split(/\r?\n/).filter((l) => l.includes('"evt":"turn_end"')).map((l) => JSON.parse(l.slice(l.indexOf("{"))) as { aborted: boolean; afterAbortMs: number | null; ttsChars: number })
  : [];
const lastServer = turnEnds.at(-1) ?? null;

// 3. activity: sampler and Rive rendering stop when the scene is inactive
const activity = await page.evaluate(async () => {
  const lab = window.__studio;
  const before = { sampler: lab.samplerRunning(), rendering: lab.riveRendering() };
  lab.setActive(false);
  await new Promise((r) => setTimeout(r, 300));
  const inactive = { sampler: lab.samplerRunning(), rendering: lab.riveRendering() };
  lab.setActive(true);
  await new Promise((r) => setTimeout(r, 300));
  return { before, inactive, after: { sampler: lab.samplerRunning(), rendering: lab.riveRendering() } };
});

// 4. inactive during a turn aborts the turn
await page.evaluate(() => window.__studio.ask("What is ClauseGuard?"));
await page.waitForFunction(() => window.__studio.state().conversation.phase === "speaking", null, { timeout: 20_000 });
await page.evaluate(() => window.__studio.setActive(false));
await page.waitForTimeout(300);
const inactivePhase = await page.evaluate(() => window.__studio.state().conversation.phase);
await page.evaluate(() => window.__studio.setActive(true));

const data = await page.evaluate(() => ({ turns: window.__studio.turns, session: window.__studio.session }));
const nav = await page.evaluate(() =>
  performance.getEntriesByType("resource").map((r) => {
    const e = r as PerformanceResourceTiming;
    return { name: e.name.split("?")[0]!.split("/").slice(-1)[0]!, transfer: e.transferSize, decoded: e.decodedBodySize };
  }).filter((r) => /\.(wasm|riv)$|rive|main/.test(r.name)),
);
await browser.close();
const llm = data.turns.at(-1)?.provider ?? "unknown";
const health = (await (await fetch(`${base}/api/health/`)).json()) as { tts?: string };
const tts = health.tts ?? "unknown";
const safe = (v: string) => v.replace(/[^a-z0-9.-]+/gi, "-");

const full = data.turns.slice(1, runs + 1);
const pct = (a: number[], p: number) => {
  const s = a.filter((x) => Number.isFinite(x)).sort((x, y) => x - y);
  return s.length ? s[Math.min(s.length - 1, Math.floor((p / 100) * s.length))]! : null;
};
const all = (k: (t: (typeof full)[number]) => number[]) => full.flatMap(k);
const interruptTurn = data.turns[runs + 1]!;
const report = {
  when: new Date().toISOString(),
  config: { llm, tts, runs, headless, base, browser: "chrome (installed)", platform: process.platform },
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
    serverAborted: lastServer?.aborted ?? null,
    serverEndedAfterAbortMs: lastServer?.afterAbortMs ?? null,
    serverTtsCharsBilled: lastServer?.ttsChars ?? null,
  },
  activity: { ...activity, phaseAfterGoingInactiveMidTurn: inactivePhase },
  usage: full.map((t) => t.usage),
  resources: nav,
  consoleErrors,
};
const stamp = report.when.replace(/[:.]/g, "-");
writeFileSync(join(outDir, "raw", `${stamp}-${safe(llm)}-${safe(tts)}.json`), JSON.stringify({ report, turns: data.turns }, null, 1));
writeFileSync(join(outDir, `latest-${safe(llm)}-${safe(tts)}.json`), JSON.stringify(report, null, 1));
console.log(JSON.stringify(report, null, 1));
