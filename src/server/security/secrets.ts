/**
 * The only module that reads Worker bindings (`cloudflare:workers` env).
 * Values never leave the server: callers get typed config, and health reports
 * presence, never contents (ARCHITECTURE.md ADR-004).
 */
import "server-only";
import { env } from "cloudflare:workers";
import type { LlmConfig } from "../providers/llm.ts";
import type { SttConfig } from "../providers/stt.ts";
import type { TtsConfig } from "../providers/tts.ts";

export interface ServerConfig {
  llm: LlmConfig;
  tts: TtsConfig;
  stt: SttConfig;
}

const num = (v: string | undefined, d: number) => (v && Number.isFinite(Number(v)) ? Number(v) : d);

/**
 * Real providers stay off until the shared spend ceiling exists (A2): with
 * ALLOW_REAL_PROVIDERS unset, every provider resolves to its mock even if a key
 * is present. Fail closed.
 */
export function serverConfig(): ServerConfig {
  // Typed as the configured literal ("0"); compare as a string so a deployed override works.
  const real = (env.ALLOW_REAL_PROVIDERS as string) === "1";
  return {
    llm: {
      provider: real ? env.LLM_PROVIDER : "mock",
      model: env.LLM_MODEL || undefined,
      effort: env.LLM_EFFORT || undefined,
      openaiKey: real ? env.OPENAI_API_KEY || undefined : undefined,
      mockTtftMs: num(env.MOCK_LLM_TTFT_MS, 350),
    },
    tts: {
      provider: real ? env.TTS_PROVIDER : "mock",
      cartesiaKey: real ? env.CARTESIA_API_KEY || undefined : undefined,
      voiceId: env.CARTESIA_VOICE_ID || undefined,
      mockTtfbMs: num(env.MOCK_TTS_TTFB_MS, 180),
    },
    stt: {
      provider: real ? env.STT_PROVIDER : "mock",
      cartesiaKey: real ? env.CARTESIA_API_KEY || undefined : undefined,
    },
  };
}

const present = (v: unknown) => typeof v === "string" && v.length > 0;

/** Presence only, for /api/health and the leak tests. Never returns a value. */
export function bindingPresence(): Record<string, boolean> {
  return {
    OPENAI_API_KEY: present(env.OPENAI_API_KEY),
    CARTESIA_API_KEY: present(env.CARTESIA_API_KEY),
    CARTESIA_VOICE_ID: present(env.CARTESIA_VOICE_ID),
    STUDIO_CANARY_SECRET: present(env.STUDIO_CANARY_SECRET),
  };
}
