/**
 * studio-api: the only place provider keys live. Nothing here persists a
 * transcript: request bodies are held in memory for the turn and dropped.
 *
 *   POST /turn    TurnRequest → text/event-stream of ServerEvent
 *   POST /stt     audio body → {text}
 *   GET  /health
 *   GET  /debug/turns   (LAB_MODE only) cancellation records, no text
 */
import corpusFile from "../generated/corpus.json";
import { LIMITS, encodeSse, type ServerEvent, type TurnRequest } from "../../../src/studio/ai/protocol.ts";
import { lab, type Env } from "./env.ts";
import { llmProvider } from "./llm.ts";
import { ttsProvider } from "./tts.ts";
import { runTurn, type TurnRecord } from "./turn.ts";
import type { CorpusEntry } from "./prompt.ts";

const corpus = (corpusFile as { entries: CorpusEntry[] }).entries;

// Per-isolate limits. Production moves these to a Durable Object / Rate Limiting
// binding with a daily spend ceiling (AI_ARCHITECTURE.md §8); M1 only needs the shape.
const WINDOW_MS = 60_000;
const TURNS_PER_WINDOW = 12;
const MAX_BODY = 16_384;
const MAX_AUDIO = 1_500_000; // ≈ 30 s of webm/opus with headroom
const hits = new Map<string, number[]>();
const recent: TurnRecord[] = [];

function limited(ip: string): boolean {
  const now = Date.now();
  const h = (hits.get(ip) ?? []).filter((t) => now - t < WINDOW_MS);
  h.push(now);
  hits.set(ip, h);
  return h.length > TURNS_PER_WINDOW;
}

function cors(req: Request, env: Env): Record<string, string> {
  const origin = req.headers.get("Origin") ?? "";
  const allowed = env.ALLOWED_ORIGINS.split(",").map((s) => s.trim());
  return allowed.includes(origin)
    ? { "Access-Control-Allow-Origin": origin, "Access-Control-Allow-Methods": "POST, GET, OPTIONS", "Access-Control-Allow-Headers": "Content-Type", Vary: "Origin" }
    : {};
}

const json = (body: unknown, status: number, headers: Record<string, string>) =>
  new Response(JSON.stringify(body), { status, headers: { ...headers, "Content-Type": "application/json", "Cache-Control": "no-store" } });

function parseTurn(body: unknown): TurnRequest | string {
  if (typeof body !== "object" || body === null) return "body must be an object";
  const b = body as Record<string, unknown>;
  if (typeof b.text !== "string" || !b.text.trim()) return "text required";
  if (b.text.length > LIMITS.inputChars) return `text over ${LIMITS.inputChars} characters`;
  if (!Array.isArray(b.history)) return "history required";
  const history = b.history
    .filter((h): h is { role: "visitor" | "jeffrey"; text: string } => !!h && (h.role === "visitor" || h.role === "jeffrey") && typeof h.text === "string")
    .slice(-LIMITS.historyTurns * 2)
    .map((h) => ({ role: h.role, text: h.text.slice(0, 700) }));
  const w = b.world as TurnRequest["world"] | undefined;
  if (!w || typeof w.area !== "string" || !Array.isArray(w.visibleTargets)) return "world required";
  return {
    text: b.text.trim(),
    history,
    world: {
      area: String(w.area).slice(0, 40),
      spot: String(w.spot).slice(0, 40),
      posture: w.posture === "sitting" ? "sitting" : "standing",
      visitorArea: String(w.visitorArea).slice(0, 40),
      visibleTargets: w.visibleTargets.slice(0, 12).map((t) => ({ id: String(t.id).slice(0, 60), shows: (Array.isArray(t.shows) ? t.shows : []).slice(0, 20).map(String) })),
      focusProjectId: typeof w.focusProjectId === "string" ? w.focusProjectId.slice(0, 60) : null,
      turn: Number.isInteger(w.turn) ? w.turn : 0,
      tourActive: !!w.tourActive,
    },
    ...(typeof b.provider === "string" ? { provider: b.provider } : {}),
    ...(typeof b.tts === "string" ? { tts: b.tts } : {}),
  };
}

function turn(req: TurnRequest, env: Env, headers: Record<string, string>): Response {
  // providers can be overridden per request only in the lab
  const llm = llmProvider(lab(env) && req.provider ? req.provider : env.LLM_PROVIDER, env);
  const tts = ttsProvider(lab(env) && req.tts ? req.tts : env.TTS_PROVIDER, env);
  const ac = new AbortController();
  const record: TurnRecord = {
    turnId: crypto.randomUUID(), provider: llm.name, model: llm.model, tts: tts.name, startedAt: Date.now(),
    endedAt: null, aborted: false, abortedAt: null, activityAfterAbortMs: null, ttsChars: 0, segments: 0, rejected: 0,
  };
  recent.push(record);
  if (recent.length > 50) recent.shift();

  const enc = new TextEncoder();
  let controller!: ReadableStreamDefaultController<Uint8Array>;
  const send = (ev: ServerEvent) => {
    if (ac.signal.aborted) return;
    try { controller.enqueue(enc.encode(encodeSse(ev))); } catch { /* closed */ }
  };
  const abort = () => {
    if (ac.signal.aborted) return;
    record.aborted = true;
    record.abortedAt = Date.now();
    record.activityAfterAbortMs = 0;
    ac.abort(new Error("client disconnected"));
  };
  const body = new ReadableStream<Uint8Array>({
    start(c) {
      controller = c;
      runTurn({ req, llm, tts, corpus, signal: ac.signal, send, record })
        .catch((err) => { if (!ac.signal.aborted) send({ type: "error", turnId: record.turnId, code: "turn_failed", message: String(err).slice(0, 300) }); })
        .finally(() => { record.endedAt = Date.now(); try { c.close(); } catch { /* cancelled */ } });
    },
    cancel: abort,
  });
  return new Response(body, { headers: { ...headers, "Content-Type": "text/event-stream", "Cache-Control": "no-store", "X-Turn-Id": record.turnId } });
}

async function stt(request: Request, env: Env, headers: Record<string, string>): Promise<Response> {
  const audio = await request.arrayBuffer();
  if (audio.byteLength === 0 || audio.byteLength > MAX_AUDIO) return json({ error: "audio size" }, 413, headers);
  if (env.STT_PROVIDER !== "cartesia" || !env.CARTESIA_API_KEY) {
    return json({ text: "Tell me about Learnly.", provider: "mock" }, 200, headers);
  }
  const form = new FormData();
  form.append("file", new Blob([audio], { type: request.headers.get("Content-Type") ?? "audio/webm" }), "clip.webm");
  form.append("model", "ink-whisper");
  form.append("language", "en");
  const res = await fetch("https://api.cartesia.ai/stt", {
    method: "POST",
    headers: { Authorization: `Bearer ${env.CARTESIA_API_KEY}`, "Cartesia-Version": "2026-08-14" },
    body: form,
  });
  if (!res.ok) return json({ error: `stt ${res.status}` }, 502, headers);
  const out = (await res.json()) as { text?: string };
  return json({ text: (out.text ?? "").slice(0, LIMITS.inputChars), provider: "cartesia" }, 200, headers);
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const headers = cors(request, env);
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });
    if (url.pathname === "/health") {
      return json({ ok: true, corpus: corpus.length, llm: env.LLM_PROVIDER, tts: env.TTS_PROVIDER, keys: { anthropic: !!env.ANTHROPIC_API_KEY, openai: !!env.OPENAI_API_KEY, cartesia: !!env.CARTESIA_API_KEY } }, 200, headers);
    }
    if (url.pathname === "/debug/turns" && lab(env)) return json(recent, 200, headers);

    if (request.method !== "POST") return json({ error: "not found" }, 404, headers);
    if (!headers["Access-Control-Allow-Origin"] && !lab(env)) return json({ error: "origin" }, 403, headers);
    const ip = request.headers.get("CF-Connecting-IP") ?? "local";
    if (limited(ip)) return json({ error: "rate_limited" }, 429, headers);

    if (url.pathname === "/stt") return stt(request, env, headers);
    if (url.pathname === "/turn") {
      const text = await request.text();
      if (text.length > MAX_BODY) return json({ error: "body too large" }, 413, headers);
      let body: unknown;
      try { body = JSON.parse(text); } catch { return json({ error: "invalid json" }, 400, headers); }
      const parsed = parseTurn(body);
      if (typeof parsed === "string") return json({ error: parsed }, 400, headers);
      return turn(parsed, env, headers);
    }
    return json({ error: "not found" }, 404, headers);
  },
};
