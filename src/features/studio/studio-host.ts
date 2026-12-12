/**
 * Studio host (client only): performs the orchestrator's effects and runs the audio-clock
 * sampler. Everything time-based reads AudioPlayer.heardTime(); the rAF loop
 * runs only while audio or timeline work is pending (SCENE_ORCHESTRATOR.md §6).
 */
import { RiveAdapter } from "./animation/rive-adapter.ts";
import { AudioPlayer, decodePcmF32 } from "./audio/player.ts";
import { CueTrack, DEFAULT_CUE_OPTIONS, phonemesToCues, wordsToCues, VISEMES } from "./animation/visemes.ts";
import { initialState, reduce, withJeffreyLine, type Effect, type Event, type State } from "./engine/reducer.ts";
import { Timeline } from "./engine/timeline.ts";
import { startTurn, transcribe, type TurnHandle } from "./conversation/client.ts";
import type { Segment, ServerEvent } from "@/shared/contracts/protocol.ts";

interface TurnMetrics {
  turnId: string | null;
  provider: string;
  tts: string;
  submitAt: number;
  firstAudibleMs: number | null;
  server: Record<string, number>;
  /** Write lag: heard time when a viseme was written minus its cue time (ms). */
  visemeLagMs: number[];
  gestureLagMs: number[];
  /** Word timings that arrived after planning: moved the gesture, or dropped it as too late. */
  gestureRefinements: ("refined" | "dropped")[];
  fps: number[];
  underruns: number;
  interSegmentGapsMs: number[];
  stopLatencyMs: number | null;
  interruptedAt: number | null;
  /** Audio events that arrived after the interrupt (should be 0). */
  eventsAfterInterrupt: number;
  usage: ServerEvent | null;
  segments: number;
  rejected: number;
  dropped: string[];
}

interface SessionMetrics { sampler: { framesActive: number; framesIdle: number }; renderingStops: number; fpsIdle: number[] }

declare global {
  interface Window {
    __studio: {
      turns: TurnMetrics[];
      session: SessionMetrics;
      state: () => State;
      ask: (text: string) => void;
      interrupt: () => void;
      ready: boolean;
      samplerRunning: () => boolean;
      riveSettled: () => boolean;
      riveRendering: () => boolean;
      setActive: (a: boolean) => void;
      setViseme: (v: number) => void;
      visemeWrites: () => number;
      bindings: () => ReturnType<RiveAdapter["bindingReport"]> | null;
    };
  }
}

export interface StudioConfig {
  /** Same-origin API base, e.g. "/api". */
  api: string;
  rivUrl: string;
  wasmUrl: string;
}

/** Mounts the studio into the DOM rendered by <Studio/>. Returns a disposer (React effect cleanup). */
export function mountStudio(cfg: StudioConfig): () => void {
  const lifetime = new AbortController();
  const signal = lifetime.signal;
  let disposed = false;
  const PROJECT_IDS = ["learnly-ai", "clauseguard", "drivemate", "jarvis", "magnet-logger", "maze-solver", "podcast-flow"].map((s) => `project:${s}`);
  const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

  // ── measurement ─────────────────────────────────────────────────────────────
  const turns: TurnMetrics[] = [];
  const session: SessionMetrics = { sampler: { framesActive: 0, framesIdle: 0 }, renderingStops: 0, fpsIdle: [] as number[] };
  let cur: TurnMetrics | null = null;

  // ── world ───────────────────────────────────────────────────────────────────
  let state = initialState();
  const player = new AudioPlayer();
  const timeline = new Timeline();
  let rive: RiveAdapter | null = null;
  let handle: TurnHandle | null = null;

  interface SegPlay {
    seg: Segment;
    phon: { phonemes: string[]; start: number[]; end: number[] };
    words: { words: string[]; start: number[]; end: number[] };
    track: CueTrack | null;
    planned: boolean;
    lastCue: number | null;
  }
  const segs = new Map<number, SegPlay>();
  let showOnDone: string | null = null;

  function dispatch(e: Event) {
    const out = reduce(state, e, PROJECT_IDS);
    state = out.state;
    for (const fx of out.effects) perform(fx);
    render();
  }

  function perform(fx: Effect) {
    switch (fx.type) {
      case "rive":
        rive?.set(fx.props);
        break;
      case "startTurn": {
        handle?.abort();
        segs.clear();
        timeline.clear();
        showOnDone = null;
        $("monitor").style.display = "none";
        player.newTurn();
        const m: TurnMetrics = {
          turnId: null, provider: "default", tts: "default", submitAt: performance.now(), firstAudibleMs: null, server: {},
          visemeLagMs: [], gestureLagMs: [], gestureRefinements: [], fps: [], underruns: 0, interSegmentGapsMs: [], stopLatencyMs: null, interruptedAt: null,
          eventsAfterInterrupt: 0, usage: null, segments: 0, rejected: 0, dropped: [],
        };
        cur = m;
        turns.push(m);
        const h = startTurn(cfg.api, { text: fx.text, history: fx.history, world: fx.world }, (ev) => onServer(ev, m));
        handle = h;
        h.done.catch((err) => dispatch({ type: "ERROR", message: `Sorry, something went wrong. ${String(err).slice(0, 120)}` }));
        break;
      }
      case "abortTurn":
        handle?.abort();
        handle = null;
        if (cur) cur.interruptedAt = performance.now();
        break;
      case "stopAudio":
        player.stop();
        timeline.clear();
        segs.clear();
        if (cur) cur.stopLatencyMs = player.metrics.stopLatencyMs;
        captions.textContent = "";
        break;
      case "scheduleSegment":
        segs.set(fx.index, { seg: fx.segment, phon: { phonemes: [], start: [], end: [] }, words: { words: [], start: [], end: [] }, track: null, planned: false, lastCue: null });
        break;
      case "showArtifact":
        showOnDone = fx.knowledgeId;
        break;
      case "announce":
        $("sr").textContent = fx.text;
        log(`announce: ${fx.text}`);
        break;
      case "setRendering":
        rive?.setRendering(fx.active);
        if (!fx.active) session.renderingStops++;
        break;
      case "startRecording":
        void startRecording();
        break;
      case "stopRecording":
        stopRecording();
        break;
    }
  }

  function onServer(ev: ServerEvent, m: TurnMetrics) {
    if (m !== cur || state.conversation.phase === "interrupted") {
      if (m.interruptedAt) m.eventsAfterInterrupt++;
      return;
    }
    switch (ev.type) {
      case "turn":
        m.turnId = ev.turnId;
        m.provider = ev.provider;
        dispatch({ type: "TURN_STARTED", turnId: ev.turnId });
        break;
      case "segment":
        m.segments++;
        m.dropped.push(...ev.dropped);
        dispatch({ type: "SEGMENT", turnId: ev.turnId, index: ev.index, segment: ev.segment });
        break;
      case "rejected":
        m.rejected++;
        log(`rejected segment ${ev.index}: ${ev.errors.join(", ")}`);
        break;
      case "audio": {
        const start = player.push(ev.index, decodePcmF32(ev.pcm), ev.sampleRate);
        const sp = segs.get(ev.index);
        if (sp && !sp.planned) {
          sp.planned = true;
          timeline.planSegment(ev.index, sp.seg, player.segment(ev.index)?.start ?? start, sp.words.start);
        }
        wake();
        break;
      }
      case "timing": {
        const sp = segs.get(ev.index);
        if (!sp) break;
        if (ev.phonemes) for (const k of ["phonemes", "start", "end"] as const) (sp.phon[k] as unknown[]).push(...(ev.phonemes[k] as unknown[]));
        if (ev.words) for (const k of ["words", "start", "end"] as const) (sp.words[k] as unknown[]).push(...(ev.words[k] as unknown[]));
        const opts = { ...DEFAULT_CUE_OPTIONS, reducedMotion: state.scene.reducedMotion };
        sp.track = new CueTrack(sp.phon.phonemes.length ? phonemesToCues(sp.phon, opts) : wordsToCues(sp.words));
        if (ev.words && sp.planned) {
          const r = timeline.refineWords(ev.index, sp.words.start);
          if (r !== "none" && cur) cur.gestureRefinements.push(r);
        }
        break;
      }
      case "segment_end":
        player.endSegment(ev.index);
        break;
      case "reply":
        dispatch({ type: "REPLY_DONE", turnId: ev.turnId, show: ev.show });
        break;
      case "metric":
        m.server[ev.name] = ev.ms;
        break;
      case "usage":
        m.usage = ev;
        break;
      case "done":
        player.finishTurn();
        break;
      case "error":
        log(`server error ${ev.code}: ${ev.message}`);
        if (ev.code === "turn_failed" || ev.code === "no_speech") dispatch({ type: "ERROR", message: "Sorry, I couldn't answer that just now." });
        break;
    }
  }

  player.on((ev) => {
    if (ev.type === "segmentstart") {
      if (cur && cur.firstAudibleMs === null && player.metrics.firstAudibleAt !== null) cur.firstAudibleMs = player.metrics.firstAudibleAt - cur.submitAt;
      dispatch({ type: "SEGMENT_AUDIBLE", index: ev.index });
    } else if (ev.type === "segmentend") dispatch({ type: "SEGMENT_END", index: ev.index });
    else if (ev.type === "drained") {
      if (cur) {
        cur.underruns = player.metrics.underruns;
        cur.interSegmentGapsMs = player.metrics.interSegmentGaps.map((g) => Math.round(g * 1000));
      }
      const said = [...segs.values()].map((s) => s.seg.speech).join(" ");
      dispatch({ type: "DRAINED" });
      if (said) state = withJeffreyLine(state, said);
      if (showOnDone) showMonitor(showOnDone);
      render();
    }
  });

  // ── audio-clock sampler: runs only while there is work ──────────────────────
  let raf = 0;
  function wake() {
    if (!raf && state.scene.active) raf = requestAnimationFrame(tick);
  }
  function tick() {
    raf = 0;
    const now = player.heardTime();
    let busy = timeline.pending > 0;
    let viseme = 0;
    const words: string[] = [];
    for (const [index, sp] of segs) {
      const clock = player.segment(index);
      if (!clock) { busy = true; continue; }
      const local = now - clock.start;
      if (local < -0.25) { busy = true; continue; }
      if (local > clock.end - clock.start + 0.25 && clock.ended) continue;
      busy = true;
      if (sp.track && local >= 0) {
        viseme = sp.track.sample(local);
        const ct = sp.track.activeCueTime();
        if (ct !== null && ct !== sp.lastCue) {
          sp.lastCue = ct;
          cur?.visemeLagMs.push(Math.round((local - ct) * 1000 * 10) / 10);
        }
      }
      if (local >= 0) {
        const heard = sp.words.words.filter((_, i) => sp.words.start[i]! <= local).length;
        words.push(...sp.words.words.map((w, i) => (i < heard ? `<span class="heard">${esc(w)}</span>` : `<span class="ahead">${esc(w)}</span>`)));
        if (!sp.words.words.length) words.push(`<span class="heard">${esc(sp.seg.speech)}</span>`);
      }
    }
    for (const a of timeline.due(now)) {
      if (a.kind === "gesture") rive?.gesture(a.name);
      else if (a.kind === "look") rive?.set({ attention: a.anchor });
      else rive?.set({ expression: a.name });
    }
    rive?.set({ viseme });
    if (words.length) captions.innerHTML = words.slice(-40).join(" ");
    session.sampler.framesActive++;
    if (busy && state.scene.active) raf = requestAnimationFrame(tick);
    else rive?.set({ viseme: 0 });
  }
  const esc = (s: string) => s.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]!);

  // ── voice (hold to talk) ────────────────────────────────────────────────────
  let recorder: MediaRecorder | null = null;
  let chunks: Blob[] = [];
  async function startRecording() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      chunks = [];
      recorder = new MediaRecorder(stream);
      recorder.ondataavailable = (e) => chunks.push(e.data);
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunks, { type: recorder?.mimeType || "audio/webm" });
        try {
          dispatch({ type: "TRANSCRIPT", text: await transcribe(cfg.api, blob) });
        } catch (err) {
          dispatch({ type: "ERROR", message: `Couldn't transcribe: ${String(err)}` });
        }
      };
      recorder.start();
      setTimeout(() => recorder?.state === "recording" && dispatch({ type: "MIC_UP" }), 30_000);
    } catch {
      dispatch({ type: "ERROR", message: "Microphone unavailable. You can type instead." });
    }
  }
  function stopRecording() {
    if (recorder?.state === "recording") recorder.stop();
  }

  // ── UI ──────────────────────────────────────────────────────────────────────
  const captions = $("captions");

  function showMonitor(id: string) {
    const el = $("monitor");
    el.style.display = "block";
    el.textContent = `On the monitor: ${id}`;
  }

  // Diagnostics render only where the page provides the panels (dev and test pages).
  const opt = (id: string) => document.getElementById(id);

  function log(s: string) {
    const el = opt("log");
    if (!el) return;
    el.textContent = `${new Date().toISOString().slice(11, 23)} ${s}\n${el.textContent}`.slice(0, 6000);
  }

  const pct = (a: number[], p: number) => {
    if (!a.length) return NaN;
    const s = [...a].sort((x, y) => x - y);
    return s[Math.min(s.length - 1, Math.floor((p / 100) * s.length))]!;
  };
  const f = (n: number | null | undefined, unit = "ms") => (n == null || Number.isNaN(n) ? "–" : `${Math.round(n)} ${unit}`);

  function render() {
    const stateEl = opt("state"), turnEl = opt("turn"), sessionEl = opt("session");
    if (!stateEl || !turnEl || !sessionEl) return;
    const c = state.character;
    stateEl.textContent = `phase ${state.conversation.phase} · behaviour ${c.behaviour} · attention ${c.attention} · turn ${state.conversation.turn} · active ${state.scene.active}`;
    const m = cur;
    if (m) {
      turnEl.innerHTML = [
        ["provider", `${m.provider} / ${m.tts}`],
        ["first audible", f(m.firstAudibleMs)],
        ["llm ttft (server)", f(m.server.llm_ttft)],
        ["first segment (server)", f(m.server.first_segment)],
        ["tts ttfb seg0 (server)", f(m.server.tts_ttfb_0)],
        ["viseme lag p50/p95", `${f(pct(m.visemeLagMs, 50))} / ${f(pct(m.visemeLagMs, 95))}`],
        ["fps min/p50", `${f(Math.min(...m.fps), "")} / ${f(pct(m.fps, 50), "")}`],
        ["underruns", String(m.underruns)],
        ["seg gaps", m.interSegmentGapsMs.join(", ") || "–"],
        ["stop latency", f(m.stopLatencyMs)],
        ["segments / rejected", `${m.segments} / ${m.rejected}`],
        ["dropped intents", m.dropped.join(", ") || "–"],
        ["gesture refinements", m.gestureRefinements.join(", ") || "–"],
      ].map(([k, v]) => `<tr><td>${k}</td><td>${v}</td></tr>`).join("");
    }
    sessionEl.innerHTML = [
      ["turns", String(turns.length)],
      ["sampler frames", String(session.sampler.framesActive)],
      ["rendering stops", String(session.renderingStops)],
      ["rive settled", String(rive?.settled ?? "–")],
      ["viseme writes", String(rive?.visemeWrites ?? 0)],
    ].map(([k, v]) => `<tr><td>${k}</td><td>${v}</td></tr>`).join("");
  }
  const renderTimer = setInterval(render, 500);

  $<HTMLFormElement>("ask").addEventListener("submit", async (e) => {
    e.preventDefault();
    const q = $<HTMLInputElement>("q");
    await player.unlock();
    dispatch({ type: "SUBMIT", text: q.value });
    q.value = "";
  }, { signal });
  $("stop").addEventListener("click", () => dispatch({ type: "INTERRUPT" }), { signal });
  document.addEventListener("keydown", (e) => e.key === "Escape" && dispatch({ type: "INTERRUPT" }), { signal });
  const mic = $("mic");
  mic.addEventListener("pointerdown", async () => { await player.unlock(); mic.setAttribute("aria-pressed", "true"); dispatch({ type: "MIC_DOWN" }); }, { signal });
  const micUp = () => { if (mic.getAttribute("aria-pressed") === "true") { mic.setAttribute("aria-pressed", "false"); dispatch({ type: "MIC_UP" }); } };
  mic.addEventListener("pointerup", micUp, { signal });
  mic.addEventListener("pointerleave", micUp, { signal });

  // scene activity: off-screen or hidden tab stops rendering and the sampler
  const stage = $("stage");
  let visible = true;
  const setActive = () => dispatch({ type: "SCENE_ACTIVE", active: visible && document.visibilityState === "visible" });
  const io = new IntersectionObserver(([en]) => { visible = !!en?.isIntersecting; setActive(); });
  io.observe(stage);
  document.addEventListener("visibilitychange", setActive, { signal });

  const rm = matchMedia("(prefers-reduced-motion: reduce)");
  rm.addEventListener("change", () => dispatch({ type: "REDUCED_MOTION", reduced: rm.matches }), { signal });

  window.__studio = {
    turns, session, ready: false,
    state: () => state,
    ask: (text) => { void player.unlock().then(() => dispatch({ type: "SUBMIT", text })); },
    interrupt: () => dispatch({ type: "INTERRUPT" }),
    samplerRunning: () => raf !== 0,
    riveSettled: () => rive?.settled ?? false,
    riveRendering: () => rive?.rendering ?? false,
    setActive: (a) => { visible = a; setActive(); },
    setViseme: (v) => rive?.set({ viseme: v }),
    visemeWrites: () => rive?.visemeWrites ?? 0,
    bindings: () => rive?.bindingReport() ?? null,
  };

  RiveAdapter.create({
    canvas: $<HTMLCanvasElement>("rive"),
    src: cfg.rivUrl,
    wasmUrl: cfg.wasmUrl,
    onFps: (fps) => {
      if (state.conversation.phase === "speaking" && cur) cur.fps.push(fps);
      else session.fpsIdle.push(fps);
    },
  }).then((a) => {
    if (disposed) { a.destroy(); return; }
    rive = a;
    if (rm.matches) dispatch({ type: "REDUCED_MOTION", reduced: true });
    addEventListener("resize", () => a.resize(), { signal });
    window.__studio.ready = true;
    log(`rive ready (${VISEMES.length} visemes)`);
    render();
  }, (err) => log(`rive failed: ${err}`));

  return () => {
    disposed = true;
    lifetime.abort();
    clearInterval(renderTimer);
    io.disconnect();
    if (raf) cancelAnimationFrame(raf);
    handle?.abort();
    player.stop();
    void player.ctx.close();
    rive?.destroy();
    rive = null;
  };
}
