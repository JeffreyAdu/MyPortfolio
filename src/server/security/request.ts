/** Request validation and abuse limits for the public API routes. */
import "server-only";
import { LIMITS, type TurnRequest } from "@/shared/contracts/protocol.ts";

export const MAX_BODY = 16_384;
export const MAX_AUDIO = 1_500_000; // ≈ 30 s of webm/opus with headroom

// First layer only: per-isolate, so it does not bound total spend. The shared
// limiter and daily spend ceiling (Durable Object) gate real providers (A2).
const WINDOW_MS = 60_000;
const TURNS_PER_WINDOW = 12;
const hits = new Map<string, number[]>();

export function rateLimited(req: Request): boolean {
  const ip = req.headers.get("CF-Connecting-IP") ?? "local";
  const now = Date.now();
  const h = (hits.get(ip) ?? []).filter((t) => now - t < WINDOW_MS);
  h.push(now);
  hits.set(ip, h);
  if (hits.size > 10_000) hits.clear();
  return h.length > TURNS_PER_WINDOW;
}

export const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });

/**
 * Same-origin only: the studio calls its own API. Browsers always send Origin on
 * cross-origin POSTs; Sec-Fetch-Site covers same-origin fetches that omit it.
 */
export function sameOrigin(req: Request): boolean {
  const origin = req.headers.get("Origin");
  if (origin) return origin === new URL(req.url).origin;
  return req.headers.get("Sec-Fetch-Site") === "same-origin";
}

export function parseTurn(body: unknown): TurnRequest | string {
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
  };
}
