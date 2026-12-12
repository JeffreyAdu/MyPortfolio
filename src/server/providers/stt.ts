/** Push-to-talk transcription: Cartesia batch STT or the mock. Audio is never stored. */
import "server-only";
import { LIMITS } from "@/shared/contracts/protocol.ts";
import { CARTESIA_VERSION } from "./tts.ts";

export interface SttConfig {
  /** "cartesia" or "mock". Anything else, or a missing key, uses the mock. */
  provider: string;
  cartesiaKey?: string | undefined;
}

export interface SttResult {
  text: string;
  provider: "cartesia" | "mock";
}

export async function transcribeAudio(cfg: SttConfig, audio: ArrayBuffer, contentType: string, signal: AbortSignal): Promise<SttResult> {
  if (cfg.provider !== "cartesia" || !cfg.cartesiaKey) return { text: "Tell me about Learnly.", provider: "mock" };
  const form = new FormData();
  form.append("file", new Blob([audio], { type: contentType }), "clip.webm");
  form.append("model", "ink-whisper");
  form.append("language", "en");
  const res = await fetch("https://api.cartesia.ai/stt", {
    method: "POST",
    signal,
    headers: { Authorization: `Bearer ${cfg.cartesiaKey}`, "Cartesia-Version": CARTESIA_VERSION },
    body: form,
  });
  if (!res.ok) throw new Error(`stt ${res.status}`);
  const out = (await res.json()) as { text?: string };
  return { text: (out.text ?? "").slice(0, LIMITS.inputChars), provider: "cartesia" };
}
