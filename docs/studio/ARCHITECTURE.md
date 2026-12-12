# Portfolio architecture — approved direction

Date: 2026-12-12. Product owner: Jeffrey Adu. Architecture/content/QA: ChatGPT. Implementation: Claude Code.
Status: **direction approved; implementation authorized in isolation; production cutover gated**.
Tracker: [issue #1](https://github.com/JeffreyAdu/MyPortfolio/issues/1); integration [draft PR #2](https://github.com/JeffreyAdu/MyPortfolio/pull/2).

This is the authoritative greenfield architecture for the portfolio. Where older studio documents specify Astro, a separate API application, Anthropic, or a traditional landing page, this document supersedes those decisions. Existing M1 measurements are historical evidence, not production benchmarks. Preserve the technical work that remains useful.

## 1. Product requirements

- Studio-first: the root URL opens the interactive animated office, not a traditional marketing/portfolio landing page or a choice screen. A lightweight accessible loading state is acceptable; do not autoplay speech before browser/user consent.
- Jeffrey is a recognisable, professionally illustrated, fully rigged character in a hoodie, jeans and black shoes. He welcomes visitors, guides them through his experience and engineering projects, and answers text or voice questions. Clearly disclose AI representation and synthetic voice.
- Provide independent exploration, skippable narration, visible mute/stop, transcript/captions and immediate access to projects, articles, résumé and contact information without requiring a tour or AI.
- Use the studio as the primary experience on mobile too; adapt controls, framing and quality to device capability. Text/reduced-motion fallback is an accessibility and failure path, not a competing homepage.
- Preserve existing public content, inbound URLs, metadata and useful deep links. Case studies must explain context, problem, constraints, architecture, decisions/tradeoffs, challenges, solutions, evidence/results and reflection. Only publish owner-approved claims.
- World perspective, camera, visitor movement and rendering composition are still design decisions. A controlled 2.5D perspective is the recommended prototype, not a fixed approved art requirement. Establish art direction with Jeffrey/ChatGPT before building the whole world.

## 2. Framework and deployment (ADR-001)

Choose React + TypeScript + **Vinext** (Next.js-compatible App Router on Vite) with native Cloudflare Workers integration. One application, one package manifest/lockfile, one repository and one logical deployment/domain. Static assets and server code are separate build outputs/execution environments, not separate products. No Astro, no separate Express/FastAPI/Worker API application, no workspaces or packages directory. Avoid static-export-only mode because live API routes are required.

Cloudflare recommends Vinext for new Next-compatible apps on Workers. It reimplements the Next.js API surface; do not assume every Next feature works identically. Use official scaffolding in a scratch location or isolated worktree, pin compatible versions and use documented Cloudflare integration. Keep the existing package manager if supported; otherwise choose one and document why. Do not retain both frameworks in the final active app.

Official reading (checked 2026-12-12):
- https://vinext.dev/docs
- https://vinext.dev/docs/deploying/cloudflare
- https://vinext.dev/compatibility
- https://developers.cloudflare.com/workers/framework-guides/web-apps/nextjs/
- https://github.com/cloudflare/vinext (upstream README, limitations, release notes and agent skills)
- https://nextjs.org/docs/app/guides/data-security (reference semantics; verify actual Vinext behavior)
- https://rive.app/docs/editor/ai/mcp
- https://rive.app/docs/llms.txt
- https://docs.cartesia.ai/llms.txt
- https://developers.openai.com/api/docs
- https://developer.mozilla.org/en-US/docs/Web/API/Web_Audio_API

## 3. Repository layout (ADR-002)

Illustrative target, create directories only when they contain real responsibilities:

```text
MyPortfolio/
  src/
    app/                         # App Router routes, layouts, metadata, API entrypoints
      layout.tsx
      page.tsx                    # studio-first root
      api/
        turn/route.ts
        transcribe/route.ts
        health/route.ts
      work/                       # preserve existing URL scheme
      writing/
      about/
      contact/
    features/
      studio/
        components/
        hooks/
        engine/                   # plain TS scene, navigation, tour, choreography
        animation/                # Rive adapter, rig contract
        audio/                    # audio clock, playback, cues
        conversation/             # turn client, event processing
      projects/
      articles/
    server/
      conversation/               # turn orchestration
      providers/                  # OpenAI, Cartesia, deterministic mocks
      knowledge/                  # approved corpus loader/compiler output
      security/                   # validation, abuse prevention, limits
    shared/
      contracts/                  # request, SSE, scene intent schemas and inferred types
      components/                 # reusable UI only
      utils/                      # truly cross-feature pure utilities
    content/                      # profile, project cases, writing, persona and tours
    styles/
  art/studio/                     # editable Rive source, sync safeguards
  public/                         # only approved compiled runtime assets
  scripts/                        # build/check/sync helpers
  tests/                          # cross-module and browser tests
  evals/studio/                   # grounding/behavior evals
  docs/studio/
  package.json
```

No internal package merely to share types. Use a small shared folder and import aliases; keep feature-specific logic inside its feature. Colocate unit tests where useful. Avoid empty layers, giant barrel files, abstract base classes and duplicate schemas. Preserve content IDs, front matter approval and existing URL semantics; inventory exact URLs before migration. Add redirects only where necessary and test status codes. /studio can alias the root without creating a second independent session.

### Dependency rules

- app route modules are thin composition/transport entrypoints. Server components may call server services; client components/features must never import server modules.
- features can import shared and their own modules; use explicit public boundaries for genuine cross-feature dependencies. Avoid circular imports.
- server imports shared contracts and approved server knowledge, never browser or Rive code. Mark private modules server-only where supported, additionally enforce with lint/import rules and negative build tests.
- shared is neutral: no dependencies on app/features/server and no secret bindings. Runtime schemas and inferred types are the contract; type-only imports do not provide runtime validation.
- studio engine must be independently testable without React, DOM, Rive, provider SDKs or network. Use narrow ports at I/O boundaries, not interfaces for every function.
- React owns DOM/UI. Scene engine owns world state and movement; Rive owns skeletal transforms; audio engine owns the playback clock. Use local React state first; Zustand only for justified shared UI state, no duplicate domain state. External store subscriptions expose low-frequency snapshots; no React state writes per animation frame.

## 4. Runtime architecture (ADR-003)

Browser: interactive React client scene, Rive runtime/asset loading, world navigation, deterministic choreography, session history, audio playback and mic capture. Server: route handlers validate request, orchestrate providers, enforce budgets and stream typed response. Browser uses same-origin HTTP, not provider keys. Worker serves static assets separately from request-time server code. Keep root metadata and useful accessible HTML on the server; lazy-load browser-only Rive/audio code safely, avoid hydration mismatch.

Turn flow: typed or push-to-talk input -> optional POST /api/transcribe -> POST /api/turn -> approved corpus + OpenAI structured response -> validate completed segments -> Cartesia audio/timing -> typed SSE -> browser audio/cues/scene. Keep existing tested pipeline and rig contract, migrate rather than rewrite. No full-duplex voice or WebSockets unless a measured need emerges. Carry bounded history per request and never persist transcripts or raw audio.

One model, deterministic scene execution. Closed vocabulary of scene intents with approved target IDs; reject unknown or impossible directives. Model cannot execute code or set coordinates. Engine decides paths, sequencing and allowed interactions. Explicit cancellation and turn IDs prevent stale audio/gestures after navigation or interruption. Event-driven completions rather than polling; frame sampling is valid for smooth motion/audio sync. AudioContext clock is timing authority; real phoneme arrival and perceptual offset must be measured. Preserve rig v1 and optional v2 locomotion/interaction contract; test runtime bindings, not just schema shape.

Use OpenAI only for live LLM reasoning and Cartesia for STT/TTS. Anthropic API integration, credential, model choices and comparisons are removed; Claude Max is for development, not a runtime dependency. Keep deterministic mocks and small provider seams for tests. Verify currently available model identifiers, costs and structured streaming support before selecting model. Fixed tour audio/timing can be generated offline after approval. Do not introduce a vector database, general agent framework, DB, Redis, queues or microservices for this corpus.

## 5. Security and privacy (ADR-004)

- API credentials live in local ignored secret files as documented by the chosen Vinext Cloudflare setup and Cloudflare production secret bindings. Prefer documented server-only access via cloudflare:workers; never put secrets in NEXT_PUBLIC_/VITE_ variables, client code, props, HTML, RSC payloads, source maps, logs, screenshots, or git. Only inert fake canaries for bundle tests.
- Before any credential-bearing network call, remove the Anima TLS override and verify normal certificate checking. Preserve clean-env and fail-closed protections; don't treat a dependency reinstall as proof no credential ever leaked.
- Public endpoint is an attack surface: enforce size/type/history limits, allowed origins where relevant, server-side intent and segment validation, timeouts, concurrent request limits, anonymous rate limits, bot protection and a coordinated hard spending ceiling (Cloudflare Durable Object or equivalent binding if necessary). A per-isolate limiter alone is not a production budget. Text-only degradation must itself be bounded. Do not expose lab/debug endpoints or enable paid public access before controls pass.
- Treat model input and corpus text as data; citations must be approved IDs. Never include private clients, credentials, photos or recordings in public content. System prompts aren't secret stores; minimize data even server-side. No persistent conversation transcripts or raw visitor audio; disable provider storage where supported, review provider retention and disclose applicable processing. Operational metrics must exclude content/PII.
- Explicit mic permission and visible recording state. No raw keys in chat or Git. Production assets are public by design.

## 6. Migration and acceptance gates (ADR-005)

Work on app/vinext-migration off latest studio-dev, not main or astro-redesign. Fetch/rebase safely; no force push, no destructive clean/reset, no production deployment/domain change. Keep draft PR #2. Open a focused migration draft PR targeting studio-dev. Keep existing branch deployable until approval. Report commits and test evidence in issue #1.

### A0 — compatibility spike (authorized now; no credentials required initially)
- Read official docs/skills and pin versions. Scaffold minimal App Router root + browser-only Rive and server route using mocks. Use documented native Cloudflare configuration, no invented shims.
- Test Rive WASM asset URLs, MIME/cache, production build, browser hydration, 13 visemes and rig swapping. Test typed SSE event ordering, chunk flushing, cancellation and abort propagation in local workerd and an isolated preview Worker if account access/authorization available. Mock-only deployment must not expose paid providers or debug data.
- Test server-only imports (deliberate client import must fail via build/lint), scan client assets, HTML, RSC and source maps for fake secret canary; test server binding access. Test public route rendering/deep link/metadata, no static-export-only API. Capture reproducible commands, screenshots and pass/fail report. No claim of deployment without actual evidence.
- If a core requirement fails, report minimal reproduction and alternatives; do not silently switch frameworks. A0 must pass before migration.

### A1 — migrate and simplify (authorized after A0 passes)
- Inventory routes/content, current tests/assets, scripts and dependency graph. Move reusable engine, audio, turn, validation, Rive, mocks and corpus logic into target ownership folders. Replace Astro content loader with framework-neutral build/schema validation while preserving IDs, approval and content; never mark drafts approved. Port public project/article/résumé/contact access and metadata. Root is studio-first even if only lab-quality mock scene exists during development; never deploy placeholder as final art.
- Convert existing API logic into thin route handlers plus server modules. Retain existing external API compatibility or explicitly migrate all callers with tests; remove Anthropic. Preserve streaming cancellation and sync guards, update scripts/CI/docs, remove obsolete Astro and separate service manifests only after parity. Use one package manager and lockfile.
- Verify baseline suite plus import boundaries, actual production build, link/redirect/metadata tests, Rive contract, mock e2e, accessibility/reduced motion, no debug production route, no secret leakage. Maintain rollback instructions. Record unresolved real-provider/device checks explicitly.
- Stop at draft review. No production merge until Jeffrey approves and ChatGPT reviews. A1 does not authorize full studio expansion.

### A2 — real integration and artwork (parallel prep; credentials and separate gate)
- Once safe local keys and stock Cartesia voice ID are supplied, benchmark available OpenAI models only; measure real STT/TTS, phoneme timing zero/arrival, audible latency, continuity, cancellation, costs and mobile formats. M1 mock results remain provisional. Test iPhone, Samsung, Windows, macOS; record actual numbers separately.
- Configure official Rive desktop MCP per its current docs and enumerate tools; use dedicated Jeffrey Studio file, protect Learnly assets. Use supported editor/browser/computer-use workflows only; don't assert desktop control without proving it. Test push/pull safeguards and single-writer ownership. Do not improve placeholder art. Jeffrey and ChatGPT own production visual identity; Claude proves rig pipeline with approved test assets.
- Respect existing G1/G2/G3 acceptance gates. No full world expansion before a polished character/workstation conversational slice passes.

## 7. Review and ownership

Jeffrey approves product and personal claims. ChatGPT authors architecture, narrative, persona and evals; reviews code and quality. Claude implements, tests and updates displaced docs. Keep content IDs stable; separate code and content commits. Reconcile README, PRODUCT_VISION, AI_ARCHITECTURE, IMPLEMENTATION_ROADMAP, COLLABORATION, ACCEPTANCE_CRITERIA and tracker against this record (preserve dated M1 evidence). Document any new decision or deviation before implementation. Prefer common, simple solutions done exceptionally well.

## 8. Decisions recorded after approval

- **2026-12-12, Jeffrey: no placeholder character anywhere visible.** This amends §6 A1 ("even if only lab-quality mock scene exists"). The geometric M1 placeholder is removed from every user-facing route and development preview. Until professional artwork is approved, the root shows a clean typographic development state and loads no Rive runtime; nothing procedurally drawn replaces it. The placeholder survives only as an isolated engine test fixture (`tests/fixtures/rive/`), injected by the runtime suite and excluded from the build. Rig contract, audio sync, engine and their tests are unchanged.
- **2026-12-12, Jeffrey: visual quality is a first-class acceptance criterion.** It is reviewed on every visible change and at every milestone, not at the end of development. See ACCEPTANCE_CRITERIA.md, "Visual quality is a first-class criterion".
