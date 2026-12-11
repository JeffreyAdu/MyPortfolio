# Implementation roadmap

Rule: **nothing beyond the vertical slice is built until the slice passes gate G3.**

## Proposed project structure

The structure adds to the repo. It rewrites nothing.

```
src/
  pages/studio/index.astro            New route. The existing pages are untouched.
  content/studio/                     Approved persona, FAQ and tour narration (new collection)
  studio/                             All studio client code, lazy-loaded on /studio/ only
    orchestrator/                     Event-driven scene state machine (pure, unit-tested)
    render/                           RiveAdapter: the only module importing @rive-app/*
    animation/                        contract.ts (view model typing), visemes.ts, lipsync.ts, directives.ts
    audio/                            AudioPlayer (clock), Recorder (push-to-talk), level meter
    ai/                               StudioSession (implements extended AskJeffreySession), SSE client, schema
    ui/                               DOM overlay: hotspots, captions, transcript, controls (accessible)
  components/ask-jeffrey/             Unchanged. Shared types are extended, not forked.
services/studio-api/                  Server: /turn, /stt, /session. Standard fetch handler plus a host adapter.
  src/{turn,stt,limits,schema,prompt}.ts
scripts/studio/
  generate-narration.ts               Offline TTS for tour lines (content-hashed)
  check-rive-contract.ts              Compares `rive inspect --json` with contract.ts
art/studio/
  character/  environment/            Editor .rev (Git LFS) + decompiled RML projects + REFERENCES.md
public/studio/
  riv/  narration/  posters/          Runtime exports and static fallbacks
evals/studio/                         Grounding and safety eval set and runner
docs/studio/                          These documents and spikes
```

Separation of concerns: content, AI, orchestration, animation, audio and rendering each sit in their own folder. The only cross-module dependency is a set of typed events. The orchestrator never imports Rive. The renderer never imports the AI code.

## Milestones and gates

### M0: Research and planning (this phase), done

Deliverables: the seven documents in this folder and the Rive capability spike.

**Gate G0:** Jeffrey reviews the documents and answers the open decisions below.

### M1: Technical spike: "talking placeholder" (about 1 week)

The goal is to prove the riskiest integration with throwaway art. It runs on a dev-only, `noindex` route (`/studio-lab/`) and is never linked.

Scope:

- Publish the spike rig to `.riv` (needs a Rive login). Load it with `@rive-app/react-webgl2`, with lazy WASM loading. Confirm on the web runtime that each construct from TECHNICAL_RESEARCH.md §2.4 works: view model binding, the joystick, the 1D blend and trigger transitions.
- `studio-api` running locally: `/turn` with Claude structured output, then Cartesia SSE TTS with word and phoneme timestamps, sent over SSE to the browser.
- `AudioPlayer`, `LipSync` and captions driven by the audio clock. Interruption.
- Measurements, logged to a report in this folder:
  - The Cartesia timestamp zero point and arrival order.
  - Latency per stage.
  - WASM and `.riv` download sizes.
  - Frame rate on a desktop and 2 phones.

**Gate G1:** latency and lip-sync quality are acceptable on placeholder art, and the art-direction style frames are approved. Style frames are produced in parallel by the illustrator.

### M2: Character production (artist-led, 2–4 weeks, in parallel with M1 where possible)

- Likeness design sheet and expression sheet from approved photos. **Jeffrey approves the likeness.**
- Layered art, then Editor rig (bones, meshes, Auto Weights plus fixes), then acting clips (idle, listen, think, speak, the gestures and the 13 visemes).
- Engineering decompiles the file to RML, wires the layers and the `Jeffrey` view model contract, and adds `check-rive-contract` to CI.

**Gate G2:** the rig plays every contract property correctly in the preview and on the web. The animator signs off on acting.

### M3: Vertical slice: the workstation (about 2 weeks after G2)

Jeffrey at the workstation (one area, 3–5 parallax planes). The visitor clicks "Say hello", and Jeffrey greets them with pre-generated audio, synchronised lips, a natural gesture and eye contact. The visitor then asks by text or voice and gets a grounded, cited, spoken answer with appropriate expression and gesture.

Also in scope:

- Interruption.
- Reduced-motion mode, keyboard-only use and screen-reader transcript.
- Mobile layout.
- Static fallbacks.
- Rate limits and spend ceiling.
- Eval set passing.

**Gate G3:** visual and technical approval against ACCEPTANCE_CRITERIA.md on real devices. **Only after G3 do we plan the rest of the studio.**

### M4: Studio expansion, planned after G3

Remaining areas, locomotion between areas, guided tour with pre-generated narration, project exhibition bound to content collections, and the architecture whiteboard.

### M5: Hardening and launch

Load and cost testing, analytics, accessibility audit, the `/ask/` migration decision, and a homepage teaser.

## Open decisions for Jeffrey (needed at G0)

1. **Rive plan.** Which plan is the workspace on? Production `.riv` files need Cadet or higher to avoid the watermark. The free plan allows 50 CLI publishes per month. Also: turn CLI analytics off (`rive analytics off`)?
2. **Hosting for `studio-api`.** Cloudflare Workers (recommended, already being evaluated), or another host? The static site's hosting can be decided separately.
3. **Runtime LLM.** Claude (`claude-opus-5-5`, recommended in AI_ARCHITECTURE.md), or a different provider? ChatGPT authoring the content is not affected either way.
4. **Voice.** An Instant Clone of Jeffrey's own voice (10–60 s of clean recording, labelled synthetic), or a stock Cartesia voice?
5. **Artist.** Who illustrates and rigs Jeffrey? Budget and timeline depend on this, and it is the critical path.
6. **Reference photos.** Confirm they stay out of the public repo, and where they are stored.
7. **Transcript retention.** Store none (the default), or opt-in for quality review?
8. **Test devices.** Which real phones can we measure on? Ideally one mid-range Android and one iPhone.

## Risks

| Risk | Likelihood | Mitigation |
|---|---|---|
| Likeness misses, or slips into the uncanny | Medium | Stylise more, not less. Get early approval at the sketch stage. |
| Lip-sync offset varies by device or browser | Medium | Calibrate per browser family. Use `outputLatency` where available. Amplitude fallback. |
| Cartesia phoneme timestamps arrive late or are coarse | Medium | Measured in M1. Fallback: word timestamps plus a text-derived phoneme guess, or amplitude. |
| Mesh-heavy rig too slow on mid-range phones | Medium | Mobile variant with fewer meshed parts. Cap DPR at 2. Pause offscreen. Canvas renderer fallback. |
| Editor and RML double-ownership conflicts | Medium | Ownership protocol (CHARACTER_RIG.md §7). One writer at a time. |
| Cost abuse | Low–medium | Bot check, limits, spend ceiling, degraded mode |
| Rive or Cartesia API changes | Low | Adapters isolate vendors. Pin versions. Contract check in CI. |
