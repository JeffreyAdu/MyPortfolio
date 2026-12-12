import { json } from "@/server/security/request.ts";
import { bindingPresence, serverConfig } from "@/server/security/secrets.ts";

export function GET(): Response {
  const cfg = serverConfig();
  return json({ ok: true, llm: cfg.llm.provider, tts: cfg.tts.provider, stt: cfg.stt.provider, bindings: bindingPresence() });
}
