# M1 report: talking placeholder vertical slice

Status: **technical spike complete on mock providers. Real-provider measurements are blocked on API keys.** Date: 2026-12-11. Branch: `studio-dev`.

> The placeholder character is a throwaway measurement fixture. It will **not** be evolved into the production character. The production character's visual identity will be set separately, to a professional game-illustration standard. What carries forward is the **rig contract** (§2), which lets the artwork be replaced without code changes.

> **Note, 2026-12-12.** Dated evidence, kept as written. Since then: the placeholder was withdrawn from every visible surface at Jeffrey's request; it survives only as the engine test fixture in `tests/fixtures/rive/`. The M1 screenshots were removed from the working tree and remain in git history (commit `face6a5`, `docs/studio/m1/*.png`). The tracked measurement summary moved to `docs/studio/m1/measurements/latest-mock-mock.json`. Paths below predate the Vinext migration; [a1/INVENTORY.md](a1/INVENTORY.md) maps every old path to its new home.

## 1. What was built

| Piece | Where | Notes |
|---|---|---|
| Placeholder rig | `art/studio/placeholder/scene.rml` → `jeffrey-placeholder.riv` (5.8 KB) | Hand-written RML. 7 layers: breath, behaviour, attention, expression, blink, gesture, mouth. 13 visemes. Look-at IK on the head, two-bone IK on the arm. `gestureFinished` output trigger. |
| Rig contract + checker | `src/studio/render/rig-contract.ts`, `scripts/studio/check-rig-contract.ts` | `yarn studio:rig <art project>` fails on any missing or renamed property or enum value (negative test done). |
| Worker | `services/studio-api/` (npm-isolated, wrangler 4.173) | `POST /turn` (SSE), `POST /stt`, `GET /health`, lab-only `GET /debug/turns`. Providers: LLM mock / Anthropic / OpenAI; TTS mock / Cartesia; STT mock / Cartesia. Per-isolate rate limit, size limits, CORS allow-list. Nothing is persisted. |
| Knowledge | `src/content/studio/` (ChatGPT-owned, approval-gated), `scripts/studio/build-corpus.ts` | Corpus: 7 projects, about 1,900 tokens. Unapproved studio entries are skipped. |
| Dev lab | `/studio-lab/`, injected only under `astro dev` | Verified absent from `astro build` output: no route, `.riv` or wasm in `dist/`. |
| Harnesses | `services/studio-api/scripts/measure-lab.ts`, `measure-cartesia.ts`, `evals/studio/bench.ts` | Lab harness drives installed Chrome through Playwright. |

The lab's turn pipeline:

```
reducer → startTurn → SSE → SegmentStream → validateSegment → per-segment TTS
  → AudioPlayer (audio clock) → CueTrack visemes + Timeline intents
  → RiveAdapter → view model
```

## 2. Replacing the placeholder (the seam)

Application code knows the character only through the view model in `rig-contract.ts`:

- **Enums:** `behaviour`, `attention`, `expression`.
- **Numbers:** `viseme` (0–12), `lookX`, `lookY`.
- **Boolean:** `reducedMotion`.
- **Triggers:** `wave`, `point`, `openPalms`, `nod`.
- **Output trigger:** `gestureFinished`.

`RiveAdapter` is the only module that imports `@rive-app`. It never names a bone, mesh, animation or layer, and has no coordinates.

A production `.riv` can therefore change everything behind the contract without touching TypeScript:

- the skeleton, meshes and weights;
- the drawn viseme and expression art;
- the number and structure of layers;
- the blend trees and the clip lengths.

The steps to swap it in:

1. Build the new art project (Editor or RML).
2. Run `node scripts/studio/check-rig-contract.ts <project>`.
3. Replace `src/studio/lab/assets/*.riv`.

Two kinds of change need code:

- **Extending the contract** (for example a new gesture) touches `rig-contract.ts`, `GESTURES` in `protocol.ts` and the rig together. That is a deliberate, reviewed change.
- **Retuning lip-sync timing** for the final mouth art is data in `visemes.ts`: `DEFAULT_CUE_OPTIONS`, and the viseme set if the artist wants more or fewer shapes.

## 3. Measurements

Setup: Windows 11, installed Chrome, headed (real GPU and audio device), `wrangler dev` and `astro dev` on localhost, mock LLM and mock TTS. 8 measured turns after 1 warm-up turn. Raw data: `m1/measurements-mock.json`.

| Metric | Result | Meaning |
|---|---|---|
| Time to first audible speech, mock providers | p50 **1,149 ms** (1,088–1,187 ms) | Dominated by the configured mock latencies (LLM TTFT 350 ms, TTS TTFB 180 ms) and the mock's streaming rate. Not a forecast. |
| Client-side share of that time | **138 ms** p50 | From the server's first audio byte to audible sound: network, base64 decode, 60 ms scheduling lead, output latency (via `getOutputTimestamp`). This part does transfer to real providers. |
| Server: first validated segment | 787 ms p50 | The mock streams JSON at about 250 tokens/s. |
| Viseme write lag vs. cue time (audio clock) | p50 **8.5 ms**, p95 **16.2 ms**, max 49.9 ms (n=1,599) | As expected for a 60 Hz sampler: uniform 0–16.7 ms. Add about one frame for display. Cues already lead by 40 ms (60 ms for bilabials), so the mouth is on time or slightly early. |
| Frame rate while speaking | p50 **60.2**, p5 **58.5**, min 31.9 (n=172 samples) | One dip, at a turn boundary. The placeholder is trivially cheap, so the production art needs its own budget test. |
| Audio continuity | **0 under-runs; 0 ms gaps between segments** (16 boundaries) | Back-to-back scheduling holds when TTS runs faster than real time. |
| Cancellation (Esc mid-speech) | Client silent in **80 ms** (30 ms ramp + output latency). **0** events processed after the interrupt. Server turn ended **1 ms** after disconnect. **0 ms** of provider activity after abort. | TTS was billed only for segment 0 (141 characters), not for the unspoken segments. |
| Scene inactive | Rive rendering stopped and rAF sampler stopped. Going inactive mid-turn moves the phase to `interrupted` and aborts the turn. | `enableSettling` is on; the sampler runs only while audio or timeline work is pending. |
| Segment validation | 24 accepted, 0 rejected, 0 intents dropped | Mock output is well-formed by construction. Real models are measured by `bench.ts`. |

### Asset sizes (production Vite build of the lab entry)

| Asset | Raw | gzip | brotli |
|---|---|---|---|
| Rive runtime + lab JS | 396 KB | 98 KB | **84 KB** |
| `rive.wasm` | 2.68 MB | 1.12 MB | **876 KB** |
| Placeholder `.riv` | 5.8 KB | 2.2 KB | 1.8 KB |

The wasm is the dominant cost. It is served same-origin (no unpkg), so it can be cached immutably and prefetched only once the visitor opts into the studio. A production character `.riv` with raster art will be far larger than this placeholder; budget it in M2.

In dev, Rive took 5.2 s from load to ready. That figure is not representative, because Vite serves the 2.5 MB unminified runtime unbundled.

### Estimated cost per conversation

Assumptions: 6 turns. About 3,000 input tokens per turn (corpus plus rules about 2,700, plus scene and history). About 200 output tokens. About 300 characters of speech per turn.

| LLM | Price (in/out per MTok) | Per conversation |
|---|---|---|
| claude-haiku-5-5 | $0.10 / $0.50 | **≈ $0.0024** |
| gpt-6-luna | $0.10 / $0.50 | **≈ $0.0024** |
| gpt-6.1-terra | $1 / $5 | ≈ $0.024 |
| claude-sonnet-5-5 | $2 / $10 | ≈ $0.048 |

TTS dominates. It uses about 1,800 Cartesia credits per conversation (1 credit per character); the dollar cost depends on the Cartesia plan. STT, if used, is about 15 credits (6 clips of 5 s).

Prompt caching may not apply: the cacheable prefix (about 2,700 tokens) may be under some models' minimum cacheable length. Measure `cachedInputTokens` in the bench.

## 4. Not yet measured (needs keys or devices)

| Item | What unblocks it |
|---|---|
| Real time to first audible speech, the LLM benchmark (latency, grounded accuracy, adherence, cost), streaming-JSON behaviour per provider | `ANTHROPIC_API_KEY`, `OPENAI_API_KEY` in `services/studio-api/.dev.vars`. Then `npm run bench -- --providers anthropic,openai`, and `npm run measure -- --llm anthropic`. |
| Cartesia timestamp zero point, timestamp arrival order, real TTFB, cancel billing, phoneme quality | `CARTESIA_API_KEY` and a stock `CARTESIA_VOICE_ID`. Then `npm run measure:cartesia`. |
| True audio-to-visual offset (end to end, through the display) | A camera/microphone rig, or a high-speed phone video of the screen. The internal write lag above is only the software share. |
| iPhone, Samsung Android, macOS | Running the lab on those devices (`astro dev --host` and `wrangler dev --ip 0.0.0.0`, plus each device's IP in `ALLOWED_ORIGINS`). |

The Cartesia request and event shapes are coded from the docs and have not been exercised yet.

## 5. Limitations and known issues

- **Throwaway mock content.** The mock LLM answers from real corpus text with a fixed template. It fails 3 of the 6 seed eval cases on purpose: it cannot identify as an AI on request or classify scope. Those checks are there for real models.
- ~~Gesture placement on early audio~~ **Resolved after review:** a word-tied gesture is placed at a text-based estimate (15 chars/s) and moved to the real word by `Timeline.refineWords` when timings arrive. A correction more than 0.25 s in the past drops the gesture rather than firing it late. One that arrives after the gesture fired changes nothing. Covered by 3 new unit tests.
- **Rate limit is per isolate only.** Production needs a Durable Object or Rate Limiting binding, a daily spend ceiling and Turnstile (planned, M2+).
- **STT is a mock.** The Cartesia STT path is untested, and `MediaRecorder` mime types on iOS Safari still need checking.
- **No shared-content sanitisation step.** Project MDX is converted to prose with regexes. This is fine for the current seven entries; revisit if the content gets complex.
- ~~Insecure TLS setting~~ **Resolved after review.** Root cause: the Anima VS Code extension (`animaapp.vscode-anima` 1.3.12) runs `process.env.NODE_TLS_REJECT_UNAUTHORIZED="0"` and `NODE_ENV="production"` unconditionally on activation. VS Code's extension host is shared, so every terminal and agent launched from VS Code inherits both values. Neither is set in the Windows user or machine environment.
  - Mitigation in the repo, which breaks nothing else: `services/studio-api/scripts/clean-env.mjs` strips both values for every studio npm script, and `assert-tls.ts` makes credential-using scripts refuse to run if verification is off. Verified: `expired.badssl.com` is rejected (`CERT_HAS_EXPIRED`) and valid hosts work.
  - Supply chain: the Worker dependencies were reinstalled with verification on, and all 149 lockfile integrity hashes matched. `yarn install --check-cache` re-fetched every Yarn package securely with no checksum mismatch.
  - Remaining choice for Jeffrey: disable Anima for this workspace, or entirely if it's unused. That removes the problem for every other project too.

## 6. Reproduce

```sh
yarn install && (cd services/studio-api && npm install)
yarn studio:test                       # 25 unit tests
yarn studio:rig art/studio/placeholder # rig contract
cd services/studio-api && npm run dev  # :8787 (builds corpus first)
yarn dev                               # :4321, open /studio-lab/
cd services/studio-api && npm run measure -- --runs 8
```

## 7. Asking for approval

M1 stops here per the directive. Next steps, pending approval:

1. Real-provider measurements as soon as keys are in `.dev.vars` (about an hour of work, no code changes expected).
2. The visual authoring investigation, Rive Editor-based (see `ASSET_PIPELINE.md`, "Editor capability audit").
3. M2 planning against these numbers.
