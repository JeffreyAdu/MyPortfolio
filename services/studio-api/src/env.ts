export interface Env {
  ALLOWED_ORIGINS: string;
  LLM_PROVIDER: string;
  LLM_MODEL: string;
  LLM_EFFORT: string;
  TTS_PROVIDER: string;
  STT_PROVIDER: string;
  LAB_MODE: string;
  MOCK_LLM_TTFT_MS: string;
  MOCK_TTS_TTFB_MS: string;
  ANTHROPIC_API_KEY?: string;
  OPENAI_API_KEY?: string;
  CARTESIA_API_KEY?: string;
  CARTESIA_VOICE_ID?: string;
}

export const lab = (env: Env) => env.LAB_MODE === "1";
