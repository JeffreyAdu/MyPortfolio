import { streamTurn } from "@/server/conversation/stream-turn.ts";
import { MAX_BODY, json, parseTurn, rateLimited, sameOrigin } from "@/server/security/request.ts";
import { serverConfig } from "@/server/security/secrets.ts";

export async function POST(request: Request): Promise<Response> {
  if (!sameOrigin(request)) return json({ error: "origin" }, 403);
  if (rateLimited(request)) return json({ error: "rate_limited" }, 429);
  const text = await request.text();
  if (text.length > MAX_BODY) return json({ error: "body too large" }, 413);
  let body: unknown;
  try { body = JSON.parse(text); } catch { return json({ error: "invalid json" }, 400); }
  const parsed = parseTurn(body);
  if (typeof parsed === "string") return json({ error: parsed }, 400);
  return streamTurn(parsed, serverConfig(), request.signal);
}
