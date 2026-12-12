import { bindings, defineConfig, defineWorker } from "cf/config";

/**
 * One Worker: pages, API routes and static assets (ARCHITECTURE.md ADR-001).
 * Secrets come from `.dev.vars` locally and Cloudflare secrets in deployment;
 * they are read only by src/server/security/secrets.ts.
 */
export default defineConfig({
  worker: defineWorker({
    name: "jeffreyadu-studio",
    entrypoint: "vinext/server/fetch-handler",
    compatibilityDate: "2026-12-12",
    compatibilityFlags: ["nodejs_compat"],
    assets: {
      htmlHandling: "none",
      notFoundHandling: "none",
      runWorkerFirst: ["/*", "!/_next/static/*", "!/*/_next/static/*"],
    },
    env: {
      ASSETS: bindings.assets(),
      // Real providers stay off until the shared spend ceiling lands (A2).
      ALLOW_REAL_PROVIDERS: bindings.text("0"),
      LLM_PROVIDER: bindings.text("mock"),
      LLM_MODEL: bindings.text(""),
      LLM_EFFORT: bindings.text("low"),
      TTS_PROVIDER: bindings.text("mock"),
      STT_PROVIDER: bindings.text("mock"),
      MOCK_LLM_TTFT_MS: bindings.text("350"),
      MOCK_TTS_TTFB_MS: bindings.text("180"),
      OPENAI_API_KEY: bindings.secret(),
      CARTESIA_API_KEY: bindings.secret(),
      CARTESIA_VOICE_ID: bindings.secret(),
      // Leak tests only: an inert fake value, never a real key.
      STUDIO_CANARY_SECRET: bindings.secret(),
    },
  }),
});
