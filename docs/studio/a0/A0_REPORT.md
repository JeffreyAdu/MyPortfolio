# A0: Vinext compatibility spike report (2026-12-12)

**Verdict.** A0 passes on local workerd. 41 of 41 runtime checks pass, along with the negative build test and the import-boundary check.

**Not yet checked.** The isolated preview Worker on Cloudflare. ARCHITECTURE.md requires it only "if access is available", and this machine has no Cloudflare credentials. Nothing has been deployed, and this report claims no deployment.

> **Note, 2026-12-12 (after this report).** At Jeffrey's request the geometric placeholder character was withdrawn from every visible surface, and the screenshots that showed it (`evidence/*.png`) were removed from the working tree. They remain in git history at commit `ddfbb9b` (`git show ddfbb9b:docs/studio/a0/evidence/viseme-00.png`). The text logs and JSON results below are unchanged. Paths to `services/studio-api/scripts/clean-env.mjs` are now `scripts/clean-env.mjs`.

**Scope.** ARCHITECTURE.md §6, A0. Mock providers only. No credential calls. No production, domain or deployment changes.

## 1. What was built

The spike is a minimal Vinext App Router app in the ADR-002 layout. It was scaffolded with the official `create-vinext-app` in a scratch location outside the repo. A1 moves it into the repository root.

| Path | Contents |
|---|---|
| `src/app/page.tsx` | Studio-first root. The server-rendered HTML has the h1, the AI disclosure, the stage DOM and links to all 7 project deep links. |
| `src/app/work/[slug]/page.tsx` | Deep link. It has `generateMetadata` (title, description, canonical, Open Graph) and returns `notFound()` for unknown slugs. |
| `src/app/api/{turn,transcribe,health}/route.ts` | Thin route handlers. |
| `src/features/studio/components/Studio.tsx` | The only `"use client"` boundary. Rive and Web Audio load in `useEffect`, after hydration. |
| `src/features/studio/engine-host.ts` | The M1 lab host, wrapped as `mountStudio()`, which returns a disposer. All listeners are scoped to an `AbortController`, so React StrictMode double-mounts are safe. |
| `src/features/studio/{engine,animation,audio,conversation}/` | M1 modules, moved with no logic changes except the API paths. |
| `src/server/conversation/stream-turn.ts` | M1 SSE turn runner. It aborts on stream cancel **and** on `request.signal`. It writes a content-free `turn_end` log line. |
| `src/server/security/{secrets,request}.ts` | Both import `server-only`. `secrets.ts` is the only reader of `cloudflare:workers` `env`. `request.ts` holds `parseTurn`, the body limits and the same-origin check. |
| `src/server/providers/{llm,tts}.ts` | Mock-only factories. The OpenAI and Cartesia ports belong to A1. Anthropic is removed. |
| `src/shared/contracts/protocol.ts` | The runtime schema and the SSE event types, unchanged. |
| `src/content/corpus.json` | The generated corpus. A1 replaces it with the validated content build. |
| `cloudflare.config.ts` | Native Cloudflare config through `cf/config`. Non-secret `bindings.text()` values, plus `STUDIO_CANARY_SECRET: bindings.secret()`, whose value comes from `.dev.vars` (gitignored). |
| `public/_headers` | Immutable caching for `/_next/static/*`, `nosniff`, and `application/octet-stream` for `.riv`. |
| `scripts/a0-verify.mjs`, `scripts/a0-negative-import.sh`, `scripts/check-boundaries.mjs` | The checks behind this report. |

### Pinned versions

| Package | Version |
|---|---|
| vinext | 1.4.8 |
| @vinext/cloudflare | 1.5.1 |
| @cloudflare/vite-plugin | 2.0.3 |
| cf | 1.1.0 |
| vite | 8.3.0 |
| @vitejs/plugin-rsc | 0.5.41 |
| react / react-dom / react-server-dom-webpack | 19.3.1 |
| typescript | 7.0.2 |
| tailwindcss | 4.3.5 |
| @rive-app/webgl2 | 2.59.0 |
| server-only | 0.0.1 |
| playwright-core | 1.66.0 |
| vitest | 5.1.2 |

Runtime: workerd 1.20261208.1 (miniflare 5.20261208.1), Node 22.20.0, Yarn 4.18.1 (node-modules linker), Chrome 158.

## 2. Results

Full log: `evidence/verify.log`. Machine-readable results: `evidence/a0-results.json`.

| Requirement (ARCHITECTURE.md A0) | Check | Result |
|---|---|---|
| Minimal App Router root, studio-first | Root returns 200. The server HTML contains the stage, the disclosure, and 7 deep links, all with trailing slashes. | PASS |
| Production build and hydration | `vite build` succeeds. In Chrome, the page hydrates (`data-hydrated`) and Rive becomes ready. There are no console errors, no hydration warnings and no 4xx requests. | PASS |
| Browser-only Rive | Rive and the WASM load only from the client effect. The server bundle renders the DOM only. | PASS |
| Rive WASM: URL, MIME, cache | `/_next/static/media/rive.<hash>.wasm` is served as `200 application/wasm` with `public, max-age=31536000, immutable`. | PASS |
| `.riv`: URL, MIME, cache | `/_next/static/media/jeffrey-placeholder.<hash>.riv` is served as `200 application/octet-stream` and immutable. Without the `_headers` rule it had **no** Content-Type. | PASS (with the rule) |
| All 13 visemes | Each of visemes 0–12 is written through the rig contract: 13 writes, 13 of 13 distinct mouth frames (`evidence/viseme-00..12.png`). | PASS |
| Rig swapping | `?rig=b` loads a second `.riv`, recoloured and built locally with `rive --publish` (local only). The runtime binding check finds the full contract v1 with no enum mismatch. The render differs (`root-rig-a.png` and `root-rig-b.png`). There are no code changes. | PASS |
| Runtime bindings, not only the schema | `RiveAdapter.bindingReport()` queries the **loaded** view model for every v1 property and its enum values, and reports which v2 properties are present. Both rigs report v1 complete, v2 none. | PASS |
| Typed SSE ordering | The order is `turn` → `segment i` before any audio or timing for `i` → `reply` after the last segment → `done` last. There is one turn id. | PASS |
| Chunk flushing | 484 network chunks. The first audio arrives at about 0.9 s and `done` at about 9.4 s. Nothing is buffered to the end. | PASS |
| Cancellation | Cancelling the reader after the first audio aborts the server turn. The server ends **1 ms** after the abort. | PASS |
| Abort propagation | A `fetch` `AbortController` abort sets `aborted: true` on the server. It stops after 0–1 ms. | PASS |
| End-to-end mock turn on the audio clock | 3 segments, 0 rejected, 0 under-runs. First audible at 1.5–1.8 s. | PASS |
| Interrupt | The client is silent in 80 ms. 0 events are processed after the interrupt. | PASS |
| Server-only imports | A deliberate `"use client"` import of `src/server/security/secrets.ts` **fails the build**: `'server-only' cannot be imported in client build`. See `evidence/negative-import.log`. | PASS |
| Dependency rules | `check-boundaries.mjs` covers engine (no React, Rive, Next or server), features, shared, server (no Rive or React) and content. Self-test 9 of 9; the tree has 0 violations. | PASS |
| Server binding access | `/api/health/` reports `STUDIO_CANARY_SECRET: true`, i.e. presence only. The value never appears. | PASS |
| Secret canary scan | The fake canary is absent from every file under `.cloudflare/output` and `dist`. It is also absent from the served HTML (including the inline RSC) and from 21 captured RSC payloads. No `.dev.vars` copy and no source map is in the public assets. Server-only identifiers are absent from the client JS. | PASS |
| Public routes, deep links, metadata | `/work/learnly-ai` → 308 → `/work/learnly-ai/`. The page has a title, description, canonical and `og:*`. An unknown slug returns 404. Client-side navigation from the root works. | PASS |
| No static-export-only API | Routes are classified λ (API) and ƒ (dynamic). There is no `output: "export"`. | PASS |
| API guards | Cross-origin → 403. Body over 16 KB → 413. Invalid JSON → 400. GET → 405. | PASS |
| No lab or debug routes | `/debug/turns`, `/api/debug/turns/`, `/studio-lab/` and `/.vite/manifest.json` all return 404. | PASS |
| Reduced motion | `prefers-reduced-motion` reaches `scene.reducedMotion` (390×844, `mobile-reduced-motion.png`). | PASS |
| Isolated preview Worker | `@vinext/cloudflare previews deploy` needs `cf auth login`. There are no credentials. | **NOT RUN** |

## 3. Decisions to review

1. **Cache choices.** The upstream skill says an agent should not choose these for the owner. I scaffolded with `--cdn-cache=none --data-cache=none --image-optimization=none --no-prerender` because that is the simplest option and needs no KV or R2. The site is small, and every page renders in the Worker on each request. Turning on ISR or prerendering later is additive. **This needs Jeffrey's or ChatGPT's confirmation.**
2. **Trailing slashes.** `trailingSlash: true` keeps the current canonical URLs (the Astro site uses `trailingSlash: "always"`). It also applies to API routes, so the client calls `/api/turn/` and `/api/transcribe/`. A request without the slash is a 308 that keeps the method, which works but costs a round trip. ARCHITECTURE.md's route names are unchanged.
3. **Corpus location.** The corpus lives in `src/content/`, not `src/server/knowledge/`. Public pages and the server both read it, and features may not import server modules. `server/knowledge/` returns in A1 for retrieval logic, reading from `content`.
4. **`_headers`.** A `public/_headers` file replaces the one vinext generates. Vinext skips its own when one exists, so the immutable rule is restated there. The file adds the `.riv` MIME type and `nosniff`.
5. **Diagnostics panel.** The spike page keeps M1's measurement panel inside a closed `<details>`. A1 removes it from the public build. Measurements will run only through test hooks gated to the test build.

## 4. Findings and caveats

- **Upstream scaffold bug.** `create-vinext-app` 1.1.0 writes `"@cloudflare/vite-plugin": "beta"`, but the registry has no `beta` dist-tag. I pinned 2.0.3. This is worth reporting upstream.
- **Viseme lag in this run** was about 100 ms at p95, against 16 ms at p95 in M1. These runs use headless Chrome with SwiftShader software WebGL, so the sampler is frame-bound. The figure is not comparable with M1's headed, GPU-backed measurement and is not a regression signal. The headed measurement is repeated in A1 through the same harness.
- **Local-only tooling routes.** `vite preview` also serves `/__debug`, a workerd devtools launcher, and `/cdn-cgi/local/explorer`. These come from the Cloudflare plugin's local runtime and are not part of the Worker. Once preview access exists, check that they are absent from a deployed preview.
- **Build warnings.**
  - Vinext internals print `INEFFECTIVE_DYNAMIC_IMPORT`. They have no functional effect.
  - Yarn reports that the `react-server-dom-webpack` peer `webpack` is missing. It is not needed with Vite.
  - Vinext marks the root route `?` (unclassified). This is expected for its static analysis.
- **Interim per-isolate limits.** The spike checks origin and body size only. ADR-004 says a per-isolate limiter is not enough. The rate limits and the Durable Object spend ceiling must exist before any real provider call. They are A1 or A2 work and gate real keys.
- **Rive Desktop MCP and desktop control.** These were investigated separately in [RIVE_DESKTOP_MCP.md](RIVE_DESKTOP_MCP.md). In short: 42 tools, read-only enumeration, no file changed. There is a security note about the unauthenticated endpoint accepting cross-origin requests.

## 5. Reproduce

Run from the app root. Wrap every Node tool in `clean-env.mjs` while the Anima extension is installed.

```bash
node <repo>/services/studio-api/scripts/clean-env.mjs yarn install
cp .dev.vars.example .dev.vars          # inert fake canary only
node <repo>/services/studio-api/scripts/clean-env.mjs yarn build
node <repo>/services/studio-api/scripts/clean-env.mjs yarn vite preview --port 4173 --strictPort > ../preview.log 2>&1 &
node <repo>/services/studio-api/scripts/clean-env.mjs node scripts/a0-verify.mjs --base http://localhost:4173 --log ../preview.log --out ../evidence
# stop preview, then:
node <repo>/services/studio-api/scripts/clean-env.mjs bash scripts/a0-negative-import.sh
node scripts/check-boundaries.mjs --self-test && node scripts/check-boundaries.mjs
```

After A1, these scripts live in the repository root, and the commands run there unchanged.

## 6. Alternatives if a later check fails

None were needed. If the deployed preview later fails a requirement that local workerd passed, the options are:
- an OpenNext-on-Workers comparison spike, using the same layout and the same tests;
- an upstream fix in vinext.

Neither is adopted without approval. There is no silent framework switch.
