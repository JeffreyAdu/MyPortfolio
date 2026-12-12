/**
 * Runtime verification against the production build in local workerd
 * (`yarn build && yarn preview > ../preview.log`). Mock providers only.
 *
 *   node scripts/verify-runtime.mjs [--base http://localhost:4173] [--log ../preview.log] [--out ../evidence] [--headed]
 *
 * Covers: URL/metadata parity with the Astro baseline (docs/studio/a1/astro-baseline.json),
 * redirects, feeds and static files, API guards, typed SSE ordering/flushing/
 * cancellation, browser hydration, Rive assets and contract bindings, all 13
 * visemes, a mock turn on the audio clock, interrupt, accessibility basics,
 * reduced motion, debug routes, and secret-canary scans of build output and
 * responses. Prints PASS/FAIL per check; exit 1 on any failure.
 */
import { chromium } from "playwright-core";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";

const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i > 0 ? process.argv[i + 1] : d; };
const BASE = arg("base", "http://localhost:4173");
const LOG = arg("log", "../preview.log");
const OUT = arg("out", "../evidence");
const HEADED = process.argv.includes("--headed");
const ORIGIN = new URL(BASE).origin;
const SITE = "https://jeffreyadu.com";
const devVars = existsSync(".dev.vars") ? readFileSync(".dev.vars", "utf8") : "";
const CANARY = (devVars.match(/^STUDIO_CANARY_SECRET=(.+)$/m) ?? [])[1]?.trim();
const BASELINE = JSON.parse(readFileSync("docs/studio/a1/astro-baseline.json", "utf8"));
const BASELINE_DIR = arg("baseline-dist", ""); // optional: old dist/ for feed body comparison
mkdirSync(OUT, { recursive: true });

const results = [];
const check = (name, pass, detail = "") => {
  results.push({ name, pass: !!pass, detail });
  const d = detail === "" ? "" : `  — ${typeof detail === "string" ? detail : JSON.stringify(detail)}`;
  console.log(`${pass ? "PASS" : "FAIL"}  ${name}${d.length > 400 ? `${d.slice(0, 400)}…` : d}`);
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const get = (path, init) => fetch(`${BASE}${path}`, { redirect: "manual", ...init });

function meta(html) {
  const m = (re) => (html.match(re) ?? [])[1] ?? null;
  const decode = (s) => s?.replace(/&amp;/g, "&").replace(/&#x27;|&#39;/g, "'").replace(/&quot;/g, '"');
  return {
    title: decode(m(/<title>([^<]*)<\/title>/)),
    description: decode(m(/<meta name="description" content="([^"]*)"/)),
    canonical: m(/<link rel="canonical" href="([^"]*)"/),
    robots: m(/<meta name="robots" content="([^"]*)"/),
    ogImage: m(/<meta property="og:image" content="([^"]*)"/),
    ogType: m(/<meta property="og:type" content="([^"]*)"/),
    jsonLd: [...new Set([...html.matchAll(/"@type":"([^"]+)"/g)].map((x) => x[1]))].sort(),
    h1: decode(m(/<h1[^>]*>([\s\S]*?)<\/h1>/)?.replace(/<[^>]+>/g, "").replace(/<!--[\s\S]*?-->/g, "").replace(/\s+/g, " ").trim() ?? null),
    links: [...new Set([...html.matchAll(/href="(\/[^"#]*)"/g)].map((x) => x[1]))].sort(),
  };
}

// ── 1. URL, metadata and link parity with the Astro baseline ────────────────
const pages = {};
for (const [url, old] of Object.entries(BASELINE)) {
  if (url === "/ask/" || url === "/404") continue;
  const r = await get(url);
  const html = await r.text();
  pages[url] = html;
  const now = meta(html);
  const name = `parity ${url}`;
  if (r.status !== 200) { check(name, false, `status ${r.status}`); continue; }
  const diffs = [];
  for (const k of ["title", "description", "canonical", "robots", "ogType"]) if (now[k] !== (old[k] && old[k].replace(/&amp;/g, "&"))) diffs.push(`${k}: ${JSON.stringify(old[k])} → ${JSON.stringify(now[k])}`);
  if (JSON.stringify(now.jsonLd) !== JSON.stringify([...old.jsonLd].sort())) diffs.push(`jsonLd: ${old.jsonLd} → ${now.jsonLd}`);
  if (url !== "/") {
    if (now.h1 !== old.h1) diffs.push(`h1: ${JSON.stringify(old.h1)} → ${JSON.stringify(now.h1)}`);
    // Every page link that still exists must still be linked (assets and the retired /ask/ excepted).
    const missing = old.links.filter((l) => !l.startsWith("/_astro/") && l !== "/ask/" && !now.links.includes(l));
    if (missing.length) diffs.push(`missing links: ${missing.join(" ")}`);
  }
  const ogOk = now.ogImage && (await fetch(now.ogImage.replace(SITE, BASE))).ok;
  if (!ogOk) diffs.push(`og:image not served: ${now.ogImage}`);
  check(name, diffs.length === 0, diffs.join("; "));
}
{
  const nf = await get("/no-such-page/");
  const html = await nf.text();
  const m = meta(html);
  check("404 page: status, noindex, title", nf.status === 404 && /noindex/.test(m.robots ?? "") && m.title === BASELINE["/404"].title, { status: nf.status, robots: m.robots, title: m.title });
  for (const id of ["learnly-ingestion-retrieval-pipeline", "rebuilding-jeffreyadu-com"]) {
    const d = await get(`/writing/${id}/`);
    check(`draft article stays unpublished: /writing/${id}/`, d.status === 404, String(d.status));
  }
  const unknown = await get("/work/not-a-project/");
  check("unknown project → 404", unknown.status === 404, String(unknown.status));
}

// ── 2. Redirects and inbound URLs ───────────────────────────────────────────
for (const [from, to, status] of [
  ["/ask/", "/", 308],
  ["/ask", "/ask/", 308],
  ["/work/learnly-ai", "/work/learnly-ai/", 308],
  ["/about", "/about/", 308],
  ["/assets/resumeupdated.pdf", "/files/jeffrey-adu-resume.pdf", 308],
]) {
  const r = await get(from);
  const loc = r.headers.get("location") ?? "";
  check(`redirect ${from} → ${to}`, r.status === status && new URL(loc, BASE).pathname === to, `${r.status} ${loc}`);
}
for (const [path, type] of [
  ["/files/jeffrey-adu-resume.pdf", "application/pdf"],
  ["/favicon.svg", "image/svg+xml"],
  ["/favicon-32.png", "image/png"],
  ["/apple-touch-icon.png", "image/png"],
  ["/icon-512.png", "image/png"],
  ["/og/default.png", "image/png"],
  ["/site.webmanifest", ""],
  ["/media/learnly-demo.mp4", "video/mp4"],
  ["/fonts/geist-latin-normal.woff2", "font/woff2"],
]) {
  const r = await fetch(`${BASE}${path}`, { method: "HEAD" });
  check(`static ${path}`, r.status === 200 && (r.headers.get("content-type") ?? "").startsWith(type), `${r.status} ${r.headers.get("content-type")}`);
}
for (const path of ["/rss.xml", "/robots.txt", "/sitemap-index.xml", "/sitemap-0.xml"]) {
  const r = await get(path);
  const body = await r.text();
  let same = null;
  if (BASELINE_DIR && existsSync(join(BASELINE_DIR, path))) {
    const norm = (s) => s.replace(/<lastBuildDate>[^<]*<\/lastBuildDate>/, "").replace(/\s+/g, " ").trim();
    const old = norm(readFileSync(join(BASELINE_DIR, path), "utf8")).replace(`<url><loc>${SITE}/ask/</loc></url>`, "");
    same = norm(body) === old;
  }
  check(`feed ${path}`, r.status === 200 && body.length > 0 && same !== false, `${r.status} ${r.headers.get("content-type")}${same === null ? "" : same ? " (matches baseline)" : " (differs from baseline)"}`);
  writeFileSync(join(OUT, path.slice(1)), body);
}
for (const path of ["/debug/turns/", "/api/debug/turns/", "/studio-lab/", "/.vite/manifest.json", "/api/stt/"]) {
  const d = await get(path);
  check(`no debug/lab route at ${path}`, d.status === 404, String(d.status));
}

// ── 3. API guards and health ────────────────────────────────────────────────
const WORLD = { area: "desk", spot: "desk", posture: "standing", visitorArea: "entrance", visibleTargets: [{ id: "monitor", shows: ["project:learnly-ai"] }], focusProjectId: null, turn: 0, tourActive: false };
const turnBody = (text = "Tell me about Learnly") => JSON.stringify({ text, history: [], world: WORLD });
const post = (body, origin = ORIGIN, signal) => fetch(`${BASE}/api/turn/`, { method: "POST", headers: { "Content-Type": "application/json", Origin: origin }, body, signal });
{
  const h = await (await get("/api/health/")).json();
  check("health reports mock providers and binding presence only", h.llm === "mock" && h.tts === "mock" && h.stt === "mock" && typeof h.bindings?.STUDIO_CANARY_SECRET === "boolean" && (!CANARY || !JSON.stringify(h).includes(CANARY)), h);
  check("cross-origin turn → 403", (await post(turnBody(), "https://evil.example")).status === 403);
  check("oversized body → 413", (await post(JSON.stringify({ text: "x", history: [], world: WORLD, pad: "x".repeat(20000) }))).status === 413);
  check("invalid JSON → 400", (await post("{nope")).status === 400);
  check("GET /api/turn/ → 405", (await get("/api/turn/")).status === 405);
  const tr = await fetch(`${BASE}/api/transcribe/`, { method: "POST", headers: { "Content-Type": "audio/webm", Origin: ORIGIN }, body: new Uint8Array(2048) });
  check("transcribe (mock) answers same-origin audio", tr.status === 200 && (await tr.json()).provider === "mock", String(tr.status));
}

// ── 4. Typed SSE: ordering, flushing, cancellation ──────────────────────────
async function readSse(res, stopAfter) {
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  const t0 = performance.now();
  const events = [];
  const chunks = [];
  let buf = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    chunks.push(Math.round(performance.now() - t0));
    buf += dec.decode(value, { stream: true });
    let i;
    while ((i = buf.indexOf("\n\n")) >= 0) {
      const block = buf.slice(0, i);
      buf = buf.slice(i + 2);
      const data = block.split("\n").filter((l) => l.startsWith("data:")).map((l) => l.slice(5).trim()).join("");
      if (data) events.push({ at: Math.round(performance.now() - t0), ev: JSON.parse(data) });
    }
    if (stopAfter?.(events)) { await reader.cancel(); return { events, chunks, cancelled: true }; }
  }
  return { events, chunks, cancelled: false };
}
const turnEnds = () => (existsSync(LOG) ? readFileSync(LOG, "utf8").split(/\r?\n/).filter((l) => l.includes('"evt":"turn_end"')).map((l) => JSON.parse(l.slice(l.indexOf("{")))) : []);
async function nextTurnEnd(before) {
  for (let i = 0; i < 50; i++) { const all = turnEnds(); if (all.length > before) return all.at(-1); await sleep(100); }
  return null;
}
{
  const res = await post(turnBody());
  check("turn is text/event-stream, no-store", res.status === 200 && res.headers.get("content-type")?.startsWith("text/event-stream") && res.headers.get("cache-control") === "no-store", `${res.status} ${res.headers.get("content-type")}`);
  const { events, chunks } = await readSse(res);
  const types = events.map((e) => e.ev.type);
  const segIdx = events.filter((e) => e.ev.type === "segment").map((e) => e.ev.index);
  const perIndex = events.every((e, k) => !("index" in e.ev) || e.ev.type === "segment" || e.ev.type === "rejected" || events.slice(0, k).some((p) => p.ev.type === "segment" && p.ev.index === e.ev.index));
  check("SSE order: turn → segments → per-index audio → reply → done", types[0] === "turn" && types.at(-1) === "done" && types.indexOf("reply") > types.lastIndexOf("segment") && segIdx.every((v, i) => v === i) && perIndex, `${segIdx.length} segments, ${events.length} events`);
  const firstAudio = events.find((e) => e.ev.type === "audio")?.at;
  check("SSE flushes incrementally", chunks.length > 5 && firstAudio < events.at(-1).at - 200, { chunks: chunks.length, firstAudioMs: firstAudio, doneMs: events.at(-1)?.at });
  check("one turn id per stream", new Set(events.map((e) => e.ev.turnId).filter(Boolean)).size === 1);

  const before = turnEnds().length;
  const partial = await readSse(await post(turnBody("What is ClauseGuard?")), (ev) => ev.some((e) => e.ev.type === "audio"));
  const rec = await nextTurnEnd(before);
  check("client disconnect aborts the server turn", partial.cancelled && rec?.aborted === true, rec ?? `no turn_end in ${LOG}`);
  check("server stops within 250 ms of abort", rec && rec.afterAbortMs !== null && rec.afterAbortMs <= 250, rec ? `${rec.afterAbortMs} ms` : "");
  check("turn log is content-free", rec && !/Learnly|ClauseGuard|"text"|speech/i.test(JSON.stringify(rec)), rec);

  const before2 = turnEnds().length;
  const ac = new AbortController();
  const res3 = await post(turnBody("Tell me about DriveMate"), ORIGIN, ac.signal);
  await res3.body.getReader().read();
  ac.abort();
  const rec3 = await nextTurnEnd(before2);
  check("fetch abort propagates to the server turn", rec3?.aborted === true, rec3 ?? "no turn_end");
}

// ── 5. Browser ──────────────────────────────────────────────────────────────
const rscBodies = [];
{
  const browser = await chromium.launch({ channel: "chrome", headless: !HEADED, args: ["--autoplay-policy=no-user-gesture-required", ...(HEADED ? [] : ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"])] });
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on("console", (m) => { if (m.type() === "error" || /hydrat/i.test(m.text())) errors.push(`${m.text()} @ ${m.location()?.url ?? ""}`); });
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("requestfinished", async (rq) => { const r = await rq.response(); if (r && r.status() >= 400) errors.push(`${r.status()} ${rq.url()}`); });
  const assets = [];
  page.on("response", async (r) => {
    const u = r.url();
    const ct = r.headers()["content-type"] ?? "";
    if (/\.(wasm|riv)(\?|$)/.test(u) || /\/_next\/static\/.*\.js$/.test(u)) assets.push({ url: u.replace(ORIGIN, ""), status: r.status(), type: ct, cache: r.headers()["cache-control"] });
    if (ct.includes("text/x-component") || /[?&]_rsc=/.test(u)) rscBodies.push(await r.text().catch(() => ""));
  });

  // Visitors: no approved character art yet, so the studio shows its development state and loads no rig.
  await page.goto(`${BASE}/`, { waitUntil: "networkidle" });
  await page.waitForFunction(() => document.documentElement.dataset.studio === "development", null, { timeout: 15000 }).catch(() => {});
  const devState = await page.evaluate(() => ({ studio: document.documentElement.dataset.studio, canvas: !!document.querySelector("canvas"), engine: !!window.__studio, heading: document.getElementById("studio-title")?.textContent }));
  check("visitors see the development state, no stand-in character", devState.studio === "development" && !devState.canvas && !devState.engine, devState);
  check("no rig or Rive runtime fetched for visitors", !assets.some((a) => /\.(riv|wasm)(\?|$)/.test(a.url)), assets.filter((a) => /\.(riv|wasm)/.test(a.url)).map((a) => a.url));
  await page.screenshot({ path: join(OUT, "root.png") });

  // Engine tests: the geometric rig is a test fixture, injected here and never part of the build.
  const fixture = readFileSync("tests/fixtures/rive/jeffrey-placeholder.riv");
  await ctx.addInitScript(() => { window.__studioTestRig = "/__test-fixtures/rig.riv"; });
  await ctx.route("**/__test-fixtures/rig.riv", (route) => route.fulfill({ body: fixture, contentType: "application/octet-stream" }));
  await page.goto(`${BASE}/`, { waitUntil: "networkidle" });
  await page.waitForFunction(() => document.documentElement.dataset.studio === "ready" && window.__studio?.ready === true, null, { timeout: 30000 }).catch(() => {});
  const ready = await page.evaluate(() => ({ studio: document.documentElement.dataset.studio, ready: window.__studio?.ready }));
  check("engine mounts with an injected rig (fixture)", ready.studio === "ready" && ready.ready === true, ready);

  const wasm = assets.find((a) => a.url.includes(".wasm"));
  check("rive.wasm: application/wasm, immutable", wasm?.status === 200 && wasm.type === "application/wasm" && /immutable/.test(wasm.cache ?? ""), wasm);
  const js = assets.filter((a) => a.url.endsWith(".js"));
  check("client JS immutable-cached", js.length > 0 && js.every((a) => /immutable/.test(a.cache ?? "")), `${js.length} chunks`);

  const b = await page.evaluate(() => window.__studio.bindings());
  check("fixture rig satisfies contract v1 at runtime", b && b.missing.length === 0 && b.enumMismatch.length === 0, b);

  const box = await page.locator("#rive").boundingBox();
  const hashes = [];
  const w0 = await page.evaluate(() => window.__studio.visemeWrites());
  for (let v = 0; v <= 12; v++) {
    await page.evaluate((x) => window.__studio.setViseme(x), v);
    await sleep(180);
    const png = await page.screenshot({ clip: { x: box.x + box.width * 0.3, y: box.y + box.height * 0.15, width: box.width * 0.4, height: box.height * 0.6 } });
    hashes.push(createHash("sha1").update(png).digest("hex"));
  }
  const writes = (await page.evaluate(() => window.__studio.visemeWrites())) - w0;
  check("13 visemes written and rendered distinctly", writes >= 12 && new Set(hashes).size >= 10, `${writes} writes, ${new Set(hashes).size}/13 distinct`);
  await page.evaluate(() => window.__studio.setViseme(0));

  await page.evaluate(() => window.__studio.ask("Tell me about Learnly"));
  await page.waitForFunction(() => { const t = window.__studio.turns.at(-1); return t && t.segments > 0 && t.firstAudibleMs !== null && window.__studio.state().conversation.phase === "idle"; }, null, { timeout: 30000 }).catch(() => {});
  const t = await page.evaluate(() => { const m = window.__studio.turns.at(-1); const lag = [...(m?.visemeLagMs ?? [])].sort((a, b) => a - b); return m && { segments: m.segments, rejected: m.rejected, firstAudibleMs: Math.round(m.firstAudibleMs ?? -1), visemeLagP50: lag[Math.floor(lag.length / 2)] ?? null, visemeLagP95: lag[Math.floor(lag.length * 0.95)] ?? null, underruns: m.underruns, phase: window.__studio.state().conversation.phase }; });
  check("mock turn end to end on the audio clock", t && t.segments > 0 && t.rejected === 0 && t.firstAudibleMs > 0 && t.underruns === 0 && t.phase === "idle", t);

  await page.evaluate(() => window.__studio.ask("What is ClauseGuard?"));
  await page.waitForFunction(() => window.__studio.state().conversation.phase === "speaking", null, { timeout: 15000 }).catch(() => {});
  await page.evaluate(() => window.__studio.interrupt());
  await sleep(600);
  const intr = await page.evaluate(() => { const m = window.__studio.turns.at(-1); return { stopLatencyMs: m.stopLatencyMs, eventsAfterInterrupt: m.eventsAfterInterrupt }; });
  check("interrupt silences audio and ignores late events", intr.stopLatencyMs !== null && intr.stopLatencyMs < 150 && intr.eventsAfterInterrupt === 0, intr);

  // Reduced motion reaches the scene (engine with the fixture, mobile viewport).
  const rm = await browser.newContext({ reducedMotion: "reduce", viewport: { width: 390, height: 844 } });
  await rm.addInitScript(() => { window.__studioTestRig = "/__test-fixtures/rig.riv"; });
  await rm.route("**/__test-fixtures/rig.riv", (route) => route.fulfill({ body: fixture, contentType: "application/octet-stream" }));
  const p2 = await rm.newPage();
  await p2.goto(`${BASE}/`, { waitUntil: "networkidle" });
  await p2.waitForFunction(() => window.__studio?.ready === true, null, { timeout: 30000 }).catch(() => {});
  check("reduced motion reaches the scene (mobile viewport)", (await p2.evaluate(() => window.__studio?.state().scene.reducedMotion)) === true);
  await rm.close();
  await ctx.close();

  // Everything below is what visitors get: no injected rig.
  const visitor = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const vpage = await visitor.newPage();
  vpage.on("console", (m) => { if (m.type() === "error" || /hydrat/i.test(m.text())) errors.push(`${m.text()} @ ${m.location()?.url ?? ""}`); });
  vpage.on("pageerror", (e) => errors.push(String(e)));
  vpage.on("requestfinished", async (rq) => { const r = await rq.response(); if (r && r.status() >= 400) errors.push(`${r.status()} ${rq.url()}`); });
  vpage.on("response", async (r) => { const ct = r.headers()["content-type"] ?? ""; if (ct.includes("text/x-component") || /[?&]_rsc=/.test(r.url())) rscBodies.push(await r.text().catch(() => "")); });
  await vpage.goto(`${BASE}/`, { waitUntil: "networkidle" });
  await vpage.click('a[href="/work/learnly-ai/"]');
  await vpage.waitForURL(`${BASE}/work/learnly-ai/`);
  await vpage.waitForLoadState("networkidle");
  check("client navigation from the studio to a case study", (await vpage.textContent("h1"))?.includes("Learnly"));
  for (const path of ["/", "/work/", "/work/learnly-ai/", "/writing/", "/about/", "/contact/"]) {
    await vpage.emulateMedia({ reducedMotion: "no-preference" });
    await vpage.goto(`${BASE}${path}`, { waitUntil: "networkidle" });
    const a11y = await vpage.evaluate(() => {
      const name = (el) => (el.getAttribute("aria-label") || el.getAttribute("title") || el.textContent || "").trim() || (el.id && document.querySelector(`label[for="${el.id}"]`)?.textContent?.trim()) || "";
      return {
        lang: document.documentElement.lang,
        h1: document.querySelectorAll("h1").length,
        skip: !!document.querySelector('a[href="#main"]') && !!document.getElementById("main"),
        imgNoAlt: [...document.querySelectorAll("img")].filter((i) => !i.hasAttribute("alt")).length,
        unnamedControls: [...document.querySelectorAll("button, a[href], input:not([type=hidden]), summary")].filter((el) => !name(el)).map((el) => el.outerHTML.slice(0, 80)),
        dupIds: (() => { const ids = [...document.querySelectorAll("[id]")].map((e) => e.id); return ids.filter((x, i) => ids.indexOf(x) !== i); })(),
      };
    });
    check(`a11y basics ${path}`, a11y.lang === "en" && a11y.h1 === 1 && a11y.skip && a11y.imgNoAlt === 0 && a11y.unnamedControls.length === 0 && a11y.dupIds.length === 0, a11y);
    // Evidence captures use reduced motion: scroll-driven reveals leave off-screen rows transparent in a full-page capture.
    await vpage.emulateMedia({ reducedMotion: "reduce" });
    await vpage.screenshot({ path: join(OUT, `page${path === "/" ? "-root" : path.replace(/\//g, "-").replace(/-$/, "")}.png`), fullPage: true });
  }
  check("no hydration/console errors or failed requests", errors.length === 0, errors.slice(0, 5));

  const mobile = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const mp = await mobile.newPage();
  // Visual quality is an acceptance criterion: nothing may push the page sideways on a phone.
  const overflow = [];
  for (const path of ["/", "/work/", "/work/learnly-ai/", "/writing/", "/about/", "/contact/"]) {
    await mp.goto(`${BASE}${path}`, { waitUntil: "networkidle" });
    const w = await mp.evaluate(() => ({ scroll: document.documentElement.scrollWidth, view: window.innerWidth }));
    if (w.scroll > w.view) overflow.push({ path, ...w });
  }
  check("no horizontal overflow at 390px", overflow.length === 0, overflow);
  await mp.goto(`${BASE}/`, { waitUntil: "networkidle" });
  await mp.screenshot({ path: join(OUT, "mobile-root.png"), fullPage: true });
  // Dark theme evidence for the visual review (explicit choice, as the theme toggle stores it).
  const dark = await browser.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: "reduce" });
  await dark.addInitScript(() => localStorage.setItem("theme", "dark"));
  const dp = await dark.newPage();
  for (const path of ["/", "/work/learnly-ai/"]) {
    await dp.goto(`${BASE}${path}`, { waitUntil: "networkidle" });
    await dp.screenshot({ path: join(OUT, `dark${path === "/" ? "-root" : path.replace(/\//g, "-").replace(/-$/, "")}.png`), fullPage: path === "/" });
  }
  await mp.evaluate(() => localStorage.setItem("theme", "dark"));
  await mp.reload({ waitUntil: "networkidle" });
  await mp.screenshot({ path: join(OUT, "mobile-root-dark.png") });
  await browser.close();
}

// ── 6. Secret canary and server code: build output and responses ────────────
{
  if (!CANARY) check("canary configured in .dev.vars", false, "copy .dev.vars.example to .dev.vars");
  const walk = (d) => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : [p]; });
  const files = [".cloudflare/output", "dist"].filter((d) => existsSync(d)).flatMap(walk);
  const publicDir = join("default", "assets");
  const hits = CANARY ? files.filter((f) => !/\.dev\.vars/.test(f) && readFileSync(f).includes(CANARY)) : [];
  check("canary absent from every built file", CANARY && hits.length === 0, hits.map((f) => relative(".", f)));
  check("no .dev.vars in public assets", !files.some((f) => f.includes(publicDir) && /\.dev\.vars/.test(f)));
  check("no source maps in public assets", !files.some((f) => f.includes(publicDir) && f.endsWith(".map")));
  check("no character rig in the build (fixture stays in tests/)", !files.some((f) => f.endsWith(".riv")), files.filter((f) => f.endsWith(".riv")).map((f) => relative(".", f)));
  const served = Object.values(pages).join("\n") + rscBodies.join("\n");
  check("canary absent from served HTML and RSC payloads", CANARY && !served.includes(CANARY), `${Object.keys(pages).length} pages, ${rscBodies.length} RSC payloads`);
  const clientJs = files.filter((f) => f.includes(publicDir) && /\.m?js$/.test(f));
  const leaked = clientJs.filter((f) => /STUDIO_CANARY_SECRET|OPENAI_API_KEY|cloudflare:workers|bindingPresence|parseTurn|api\.openai\.com|api\.cartesia\.ai/.test(readFileSync(f, "utf8")));
  check("server code and provider endpoints absent from client JS", clientJs.length > 0 && leaked.length === 0, leaked.map((f) => relative(".", f)));
}

writeFileSync(join(OUT, "results.json"), JSON.stringify({ base: BASE, at: new Date().toISOString(), headed: HEADED, results }, null, 1));
const failed = results.filter((r) => !r.pass);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
process.exit(failed.length ? 1 : 0);
