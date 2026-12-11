# Inside Jeffrey's Studio: technical research

Status: Phase 0 findings, 2026-12-11. Nothing here is implemented in the site yet.

This document records what was verified, what was only read in documentation, and what is still unknown. Each claim carries one of three tags:

- **[verified]**: run on this machine during Phase 0.
- **[docs]**: stated in official documentation, not yet tested.
- **[unknown]**: not stated anywhere we read. Must be measured before we depend on it.

---

## 1. Existing repository

| Area | Finding |
|---|---|
| Framework | Astro 7, static output (`build.format: directory`), no server adapter. MDX, Tailwind v4, sitemap. |
| React | One island only: `src/components/ask-jeffrey/AskJeffrey.tsx`, mounted `client:visible` on `/ask/`. |
| Content | Collections `projects` and `writing` in `src/content.config.ts`. The schema deliberately makes unverified facts optional (`role`, `status`, dates, outcomes). Profile data lives in `src/data/profile.ts`. |
| Ask Jeffrey | `types.ts` defines `AskJeffreySession` (state, turns, citations, context artifacts, `interrupt()`, mic toggle). `preview-session.ts` is a keyword search that admits it is not an AI. `knowledge.ts` builds a small public knowledge index at build time. `Avatar.tsx` is a placeholder with a `state` prop. |
| Deployment | CI builds only (`.github/workflows/ci.yml`). Hosting is undecided. Branch `astro-redesign` is unmerged and unpushed. |
| Secrets | None in the repo. There is no server runtime to hold them yet. |

**What this means for the studio**

1. The `AskJeffreySession` contract is a good seam. The studio should extend it with scene events and keep `/ask/` working unchanged.
2. A server component is unavoidable. LLM, TTS and STT keys cannot ship to the browser. Section 6 covers where it runs.
3. The approved knowledge base is small: 7 projects, 2 drafts and a profile. It fits in a cached system prompt. We do not need a vector database.

---

## 2. Rive CLI and Rive Markup Language (RML)

### 2.1 Installation and account [verified]

- Installed `rive 1.14.1` on Windows 11 with the official PowerShell installer (`https://releases.rive.app/cli/install.ps1`). The script was read before running. It checks the tarball's SHA-256 against a manifest, installs to `%USERPROFILE%\.rive`, and adds `%USERPROFILE%\.rive\bin` to the user `PATH`.
- `rive doctor` passes. Auth shows "not logged in".
- The CLI sends usage analytics by default: command names, version, OS, install ID, and the account ID and plan once signed in. It does not send argument values or file contents. Turn it off with `rive analytics off`. **Decision for Jeffrey.**
- **Without `rive login`, no `.riv` is written.** `--verify`, `inspect`, `--screenshot` and `--data-dump` all work offline. Building a runtime file printed: *"not signed in, so no .riv file is saved."* Producing any web asset therefore needs a Rive account.

### 2.2 Plan limits [docs]

| | Free | Cadet | Voyager |
|---|---|---|---|
| CLI publishes + pushes per month | 50 | 500 | 5,000 per seat |
| Watermark on `--publish` | yes | no | no |

Exceeding the allowance exits with code 9. Editor exports, `--verify`, `--screenshot`, `rive pull` and `--rev` do not count against it. The watermark rule means a production `.riv` needs Cadet or higher. Jeffrey's current plan is unknown (see the open decisions in IMPLEMENTATION_ROADMAP.md).

### 2.3 What RML is [docs + verified]

- XML. One element per Rive type and one attribute per property. Ids look like `0:12`. Colours are ARGB hex. Rotation is in radians, keyframes in frames, and transition durations in milliseconds.
- A project is `rive.yaml` plus any number of `.rml` files, assets, `.luau`/`.as` scripts and `.wgsl` shaders. It is plain text and diffs cleanly.
- `rive create` writes `AGENTS.md` and `CLAUDE.md` (which imports `AGENTS.md`). The key rules from the generated `AGENTS.md`:
  - Look up every type and property with `rive schema` and `rive docs`, never from memory.
  - **Edit the `.rml` directly. Never write a script that generates it.** Regenerating drops ids and wipes edits made in the Rive Editor.
  - After each edit, run `rive . --verify` and `rive inspect . --summary`. Check appearance with `--screenshot`.
  - Do not preview with `rive push` (it uploads), and do not test in a web runtime before signing (see 2.6).
  - `rive illustrate` makes artwork through "Quiver". It costs agent credits from a workspace, and the user must be told whenever it is used.
- Round trip with the Editor:
  - `rive create --from-rev` decompiles an Editor `.rev` into RML.
  - `rive push` uploads a project to a bound Editor file.
  - `rive pull` **overwrites** the local scene, scripts and assets.
  - There is no merge. Only one side may own a file at a time.

### 2.4 Capability spike [verified]

To avoid assuming RML features exist, we built a deliberately crude rig and drove it headlessly. Source: [`spikes/rive-capability-spike/scene.rml`](spikes/rive-capability-spike/scene.rml).

| Capability | Result |
|---|---|
| `RootBone`/`Bone` chains, shapes parented to bones | Works |
| Two-bone `IKConstraint` (`parentBoneCount="1"`, `invertDirection`) reaching an animated target | Works. The arm follows the target during the `wave` gesture. |
| View model with number, boolean, trigger and custom enum properties, plus a default instance | Works. Verified with `--data-dump`. |
| Trigger property → `AnyState` transition → one-shot gesture → exit-time return to rest | Works (`--data=wave=1` mid-run) |
| Viseme layer: number property → `TransitionViewModelCondition` → mouth pose states with 30–60 ms blends | Works. The mouth shape changes with `viseme=1` and `viseme=3`. |
| `Joystick` with `x`/`y` bound to view model numbers, scrubbing two range timelines (eye look) | Works. The eyes move with `lookX`/`lookY`. |
| `BlendState1DViewModel` bound to a number (0–100) | Builds and runs. The head-tilt effect is visible but subtle. |
| Five concurrent `StateMachineLayer`s (breath, energy, blink, mouth, gesture) | Works. The layers run independently. |

Problems the compiler caught: cubic keys without a `CubicEaseInterpolator`, and an enum instance value that was not an id reference.

One problem it did not catch: shapes nested inside another `Shape` did not draw. The face had to be moved to a sibling node. "Clean build ≠ correct file" is real, so screenshots are mandatory.

### 2.5 Documented limits that shape the plan [docs]

- **The CLI has no auto-trace, triangulation or auto-weight step.** The Editor has Auto Trace and Auto Weights. For skinned meshes, Rive's own guidance is to take them from a designer's `.rev` rather than hand-author packed weights.
- Each mesh vertex can have at most 4 bone influences, and weights must sum to 255.
- A mesh must sit inside an `Image`. A bad `triangleIndexBytes` fails the **whole file**.
- Blend weights run 0–100, children must be in ascending order, and every pose must key every blended property. None of this is reported by the compiler.
- Head turns from a front drawing reach about ±20° with a depth-weighted mesh. A larger turn needs separate drawn views.
- "The preview is not the web runtime." Known web differences:
  - The opening frames can be skipped.
  - One-frame ramps flash.
  - Additive blending on a transparent artboard draws nothing.
  - **Files that contain scripts (Luau/AnimaScript) must be signed with `--publish`, or the web runtime rejects them.**
- Audio only plays in the preview window. Headless runs cannot check it.

### 2.6 Conclusion on Rive

RML plus the CLI is good for the *logic* layer: view models, state machine layers, transitions, constraints, gesture timing, and verification in CI-style checks. It is not a way to *draw or rig* a likeness of Jeffrey. That needs the Rive Editor and a human artist and rigger (see CHARACTER_RIG.md). The vertical slice should avoid scripting so that signing does not become a dependency.

---

## 3. Rive web runtime [docs]

- React packages are at 4.43.0, released 10 Dec, on JS runtime 2.59.0 [verified via npm]:
  - `@rive-app/react-webgl2`: Rive Renderer, best fidelity, needed for vector feathering.
  - `@rive-app/react-canvas`: Canvas2D, suits many instances on screen.
  - `@rive-app/react-canvas-lite`: drops text, layout, audio and scripting.
- Data binding is the current API. State machine inputs are "deprecated" but still work.
  - Hooks: `useViewModel`, `useViewModelInstance`, and `useViewModelInstanceNumber`/`Boolean`/`String`/`Enum`/`Trigger`/`Color`/`List`/`Image`/`Artboard`.
  - `autoBind: true` binds the default instance.
  - `bind()` is expensive. Set all instances first, then bind once.
  - Values reach bound elements on the next advance.
- Performance: WebGL contexts are capped per page, so use one canvas per view or `useOffscreenRenderer`. Other options: `enableSettling` for idle art, and `deferDecoding` for files with many artboards.
- **[unknown]** WASM download size, mesh performance on mid-range Android, and whether every construct in §2.4 behaves the same in the web runtime. All three are measured in milestone M1.

---

## 4. Cartesia (speech) [docs]

API version `2026-08-14`. Auth is `Authorization: Bearer` with a server key, or with a short-lived access token in the browser.

### 4.1 TTS over SSE (`POST https://api.cartesia.ai/tts/sse`)

- Models: `sonic-3.6` (default), `sonic-3.5`, `sonic-3`, `sonic-latest`.
- Output: container `raw` only, as `pcm_f32le`/`pcm_s16le` at 8–48 kHz.
- `add_timestamps` returns word timings. `add_phoneme_timestamps` returns `{phonemes[], start[], end[]}` in **seconds**, in the **IPA** alphabet.
- `generation_config` sets speed (0.6–1.5), volume and emotion (sonic-3 and later).
- `pronunciation_dict_id` lets us fix names like "Learnly", "ClauseGuard" and "Genertiaa".
- Events: `chunk` (base64 audio), `timestamps`, `phoneme_timestamps`, `done`, `error`.

### 4.2 TTS over WebSocket (`wss://api.cartesia.ai/tts/websocket`)

- Several `context_id`s can share one connection. `continue: true` streams transcript text in pieces, which helps when text comes from an LLM.
- Cancel with `{context_id, cancel: true}`. `flush` returns `flush_done`.

### 4.3 STT

- Batch: `POST /stt`, model `ink-whisper`, multipart. Accepts webm/ogg/mp3/wav, returns word timestamps if asked, and is billed at 1 credit per 2 seconds.
- Streaming STT (`/stt/websocket`, `/stt/turns/websocket` with turn detection) exists. It is out of scope for the turn-based design.

### 4.4 Browser tokens and cost

- Browser tokens: `POST /access-token` with `{grants:{tts,stt}, expires_in}`. The docs example uses 60 s.
- Cost: TTS is about 1 credit per character. Rate and concurrency limits are **[unknown]**.

### 4.5 Unknowns to measure in M1

1. **What is the phoneme timestamps' zero point?** Is it the first audio sample of the generation, or something else? Do timestamps arrive before, with, or after the audio chunks they describe? This decides whether lip sync can start before the whole reply is synthesised.
2. Does `use_normalized_timestamps` change phoneme timing?
3. What is time-to-first-chunk from Ottawa, for SSE and for WebSocket?
4. Does an Instant Clone of Jeffrey's voice (10–60 s of audio) sound acceptable, or is a stock voice better? Either way, the voice must be labelled synthetic.

---

## 5. Web Audio [docs + established practice]

- The **`AudioContext.currentTime` clock is the authority** for lip sync. It advances with audio actually rendered, not with `setTimeout` or frame timing.
- Streamed PCM is scheduled as consecutive `AudioBufferSourceNode`s at `startAt = max(ctx.currentTime + lead, prevEnd)`. For the vertical slice this is simpler than an `AudioWorklet` ring buffer, and enough for turn-based playback.
- Each reply records `t0` (the context time its first sample plays). A viseme cue at phoneme time `p` fires when `currentTime - t0 - outputLatency ≥ p - anticipation`.
- `AudioContext.outputLatency` is not available in every browser. Fall back to `baseLatency` and a per-device calibration constant.
- The render loop reads the clock once per `requestAnimationFrame` and pushes **changes only** into the Rive view model. The audio clock drives everything. The frame loop is the sampler, not a timer.
- An `AudioContext` must be created or resumed during a user gesture (autoplay policy). That fits the "Say hello" button design.
- Mic: `getUserMedia` plus `MediaRecorder` (webm/opus, or mp4 on Safari) as push-to-talk, capped at 30 s.

---

## 6. LLM and server runtime

### 6.1 Model [docs: Anthropic skill reference, cached 2026-11-03]

- Default: Claude Opus 5.5 (`claude-opus-5-5`), at $4 / $20 per million tokens and $0.20 per million for cache reads.
- Thinking cannot be disabled on Opus 5.5. Use `output_config.effort: "low"` for conversational latency and tune it against an eval.
- Structured outputs go in `output_config.format` with a JSON schema. Forced `tool_choice` is rejected on this model, so the JSON reply uses structured output, not a forced tool.
- The approved corpus (persona plus case studies) goes in a frozen system prompt marked `cache_control`. A typical turn is then about $0.01. (Estimate: about 15k cached input tokens and about 400 output tokens.)
- Refusal fallbacks (`fallbacks: "default"`, beta `server-side-fallback-2026-07-01`) are enabled by default.
- **Decision for Jeffrey:** the brief says ChatGPT will *author* the approved content. That is independent of which model *answers* at runtime. This plan assumes Claude at runtime unless told otherwise.

### 6.2 Where the server runs

- Memory and README say hosting is undecided, and Cloudflare is being evaluated.
- Recommendation: a separate, small HTTP service in `services/studio-api/`, written against the standard `fetch` handler so it runs on Cloudflare Workers, Deno or Node with a thin adapter.
- The Astro site stays static. `/studio/` calls the API by URL.

---

## 7. Measured latency budget (targets, to be confirmed in M1)

| Stage (voice turn) | Target p50 |
|---|---|
| End of push-to-talk → STT text | ≤ 700 ms for a 5 s clip |
| LLM first complete speech segment | ≤ 1,200 ms |
| TTS first audio chunk | ≤ 300 ms |
| **Release of mic → Jeffrey starts speaking** | **≤ 2.5 s** |
| Text turn: submit → first audio | ≤ 1.8 s |

While waiting, Jeffrey shows a "thinking" behaviour (eyes drift up and aside, then a small nod when audio arrives), so the wait reads as intentional.

---

## 8. Sources read

Rive:
- docs/llms.txt, cli/overview, cli/getting-started, cli/agents, cli/reference/commands, cli/monthly-allowance
- runtimes/advanced-topic/rml, runtimes/data-binding, runtimes/react/react, runtimes/react/data-binding, runtimes/choose-a-renderer/overview, runtimes/web/canvas-vs-webgl
- editor/data-binding (overview, property-types, migration-guide)
- features, use-cases/character-animation
- github.com/rive-app/rive-react and its releases
- Local `rive docs`: rigging, easing, data, state-machines, format, gotchas, workflow, publishing, assets

Cartesia:
- llms.txt, tts/sse, tts/websocket, stt/transcribe, authenticate-your-client-applications, pricing, tts-models/latest, clone-voices, phonemes

MDN:
- Web Audio API. Its timing model is used as described in §5.
