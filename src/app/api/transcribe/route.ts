import { transcribeAudio } from "@/server/providers/stt.ts";
import { MAX_AUDIO, json, rateLimited, sameOrigin } from "@/server/security/request.ts";
import { serverConfig } from "@/server/security/secrets.ts";

export async function POST(request: Request): Promise<Response> {
  if (!sameOrigin(request)) return json({ error: "origin" }, 403);
  if (rateLimited(request)) return json({ error: "rate_limited" }, 429);
  const audio = await request.arrayBuffer();
  if (audio.byteLength === 0 || audio.byteLength > MAX_AUDIO) return json({ error: "audio size" }, 413);
  try {
    return json(await transcribeAudio(serverConfig().stt, audio, request.headers.get("Content-Type") ?? "audio/webm", request.signal));
  } catch {
    return json({ error: "stt_failed" }, 502);
  }
}
