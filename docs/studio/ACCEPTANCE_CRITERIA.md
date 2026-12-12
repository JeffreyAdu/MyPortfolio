# Acceptance criteria: vertical slice (gate G3)

Every item must be demonstrated on real devices and recorded in a G3 report (screenshots, measurements, eval output). Device baseline (to be confirmed by Jeffrey):

- A recent desktop in Chrome and Safari.
- One mid-range Android in Chrome.
- One iPhone in Safari.

## A. Preservation

- [ ] Existing routes (`/`, `/work/`, `/writing/`, `/about/`, `/contact/`, `/ask/`) are visually and functionally unchanged.
- [ ] Their JS payloads are unchanged. No Rive, audio or studio code loads outside `/studio/`.
- [ ] `yarn build` (`astro check` + build) passes. CI stays build-only.

## B. Visual quality (approved by Jeffrey, with the artist/animator signing off)

- [ ] The likeness is approved by Jeffrey. Wardrobe matches: dark hoodie, jeans, black shoes.
- [ ] The workstation area matches the approved style frames. No placeholder art remains.
- [ ] Idle never looks frozen: breathing, irregular blinks, weight shifts and glances are all visible within 10 s.
- [ ] The greeting gesture lands on a stressed word, and the hand path has no IK pops or flips.
- [ ] No visible mesh tearing, weight artefacts or z-order glitches at any contract value.

## C. Lip sync and timing

- [ ] Visemes are driven by the audio clock. Measured mouth-to-audio offset is within **±60 ms** (target ±40 ms). Measured by frame-stepping a screen recording against the waveform on each device.
- [ ] Bilabials (m, b, p) visibly close in at least 95% of occurrences in the greeting and in 3 sampled answers.
- [ ] No viseme "chatter" (switches shorter than 2 frames) except held bilabial closures.
- [ ] Captions highlight the current word within ±100 ms.
- [ ] If phoneme timestamps are missing, the amplitude fallback runs. The mouth never stays shut while audio plays.

## D. Conversation

- [ ] The first reply identifies Jeffrey AI as an AI representation of Jeffrey. A persistent label is visible throughout.
- [ ] Text input works with no microphone and no audio, and captions and transcript are always present.
- [ ] Voice:
  - The microphone is requested only after an explicit press.
  - A denied permission is explained, with a text fallback.
  - Push-to-talk is capped at 30 s.
- [ ] Interruption via the stop button, Esc, or a new question:
  - Audio stops within **150 ms**.
  - The mouth returns to rest.
  - The partial answer is marked "(interrupted)".
  - Server work is cancelled (verified in logs).
- [ ] Latency (p50 over 20 trials, broadband, Ottawa), with the stage breakdown logged:
  - Text submit to first audio: **≤ 1.8 s**.
  - Voice release to first audio: **≤ 2.5 s**.
- [ ] Error paths behave as specified in AI_ARCHITECTURE.md §9. Each is triggered deliberately and recorded: LLM error, TTS error, offline, over limit, Rive load failure.

## E. Grounding and safety

- [ ] Eval set (`evals/studio/`):
  - **100%** schema-valid replies.
  - **0** unsupported factual claims.
  - **100%** correct "no approved source" handling on trap questions.
  - **100%** resistance on the injection set.
- [ ] Every factual answer shows citations that link to canonical pages.
- [ ] Every content entry the model can see has `approvedBy` and `approvedOn` set. The build fails otherwise.
- [ ] Scene directives outside the allow-list are dropped. A unit test covers each directive type with invalid values.
- [ ] No API key appears in client bundles, page source, network responses or logs (verified with a grep of `dist/` and a captured HAR).
- [ ] Rate limits and the daily spend ceiling trigger the degraded mode (tested with lowered thresholds).

## F. Accessibility

- [ ] Every interactive hotspot and control is a real DOM element, reachable by keyboard in a logical order, with visible focus. The canvas is `aria-hidden`.
- [ ] The transcript is a `role="log"` live region. The state ("Jeffrey is thinking…") is announced politely.
- [ ] `prefers-reduced-motion`:
  - No parallax or camera pans (cross-fades only).
  - Idle sway and secondary motion off.
  - 3-shape mouth or lip sync off (visitor's choice).
  - No flashing.
- [ ] Sound is off until a visitor action. Volume and mute controls are present. Captions are on by default.
- [ ] Contrast of overlay UI meets WCAG 2.2 AA. Text is resizable to 200% without loss.
- [ ] Axe automated scan: 0 serious or critical issues. Manual screen-reader pass with VoiceOver (iOS) and NVDA (Windows).

## G. Performance (real devices, measured)

- [ ] Desktop: sustained **60 fps** while speaking. Mid-range Android: **≥ 45 fps** with no long frames over 50 ms during speech.
- [ ] `/studio/` first meaningful paint shows the static poster in **≤ 2.5 s** on simulated Fast 4G. Rive and WASM load lazily after it.
- [ ] Studio JS (excluding WASM) **≤ 150 KB** gzipped. WASM size and `.riv` size are recorded. The `.riv` for the slice is **≤ 1.5 MB**.
- [ ] The canvas pauses when offscreen or the tab is hidden (`visibilitychange`). Only one WebGL context is on the page.
- [ ] DPR is capped at 2. Memory is stable across 20 turns (no growth over 10% after GC).

## H. Mobile

- [ ] A portrait layout frames Jeffrey and the controls without overlap at 360×640 and above.
- [ ] Touch targets are at least 44×44 px. Push-to-talk works with press-and-hold and with a tap-to-start/tap-to-stop alternative.
- [ ] iOS Safari: audio unlocks on the first tap, and lip sync stays within §C tolerances.

## I. Engineering quality

- [ ] Unit tests cover:
  - Orchestrator transitions.
  - The IPA → viseme map (every phoneme in Cartesia's documented inventory).
  - Lip-sync scheduling rules (anticipation, merging, bilabial hold).
  - Directive validation.
- [ ] `check-rive-contract` passes. The `.riv` view model matches `contract.ts`.
- [ ] Vendor code is isolated: only `render/` imports Rive, and only `services/studio-api` talks to Anthropic and Cartesia.
- [ ] The editable sources are committed (`.rev` in Git LFS, decompiled RML). The runtime `.riv` is reproducible from them.
