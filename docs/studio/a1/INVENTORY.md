# A1 inventory: before and after the Vinext migration

Date: 2026-12-12. Branch: `app/vinext-migration`. Baseline: the Astro site and `services/studio-api` on `studio-dev` (A0 commit `ddfbb9b`).

## 1. Routes

| URL | Before (Astro) | After (Vinext) | Verified |
|---|---|---|---|
| `/` | Marketing home (hero, featured work, lab, Ask Jeffrey teaser) | **Studio-first root** (`src/app/page.tsx`): disclosure, studio (development state until art is approved), "Explore without the guide" links to every project, work, writing, about, résumé, contact | metadata parity, a11y, JSON-LD |
| `/work/` | `pages/work/index.astro` | `src/app/work/page.tsx` | title, description, canonical, OG, links |
| `/work/<id>/` (7) | `pages/work/[slug].astro` | `src/app/work/[slug]/page.tsx` (`generateStaticParams`, unknown id → 404) | each page against the baseline |
| `/writing/` | `pages/writing/index.astro` | `src/app/writing/page.tsx` (announced drafts listed as "In progress", unlinked) | baseline |
| `/writing/<id>/` | `pages/writing/[slug].astro` | `src/app/writing/[slug]/page.tsx`; drafts 404 in production | both drafts return 404 |
| `/about/`, `/contact/` | `.astro` pages | `src/app/about/page.tsx`, `src/app/contact/page.tsx` | baseline |
| `/ask/` | Ask Jeffrey text preview (React island) | **308 → `/`** (`next.config.ts`); the studio replaces it | redirect test |
| `/assets/resumeupdated.pdf` | Astro endpoint redirect | **308 → `/files/jeffrey-adu-resume.pdf`** | redirect test |
| `/rss.xml`, `/robots.txt`, `/sitemap-index.xml`, `/sitemap-0.xml` | Astro endpoints / `@astrojs/sitemap` | `src/app/<name>/route.ts` (force-static) | byte-compared with the Astro build |
| `/og/default.png`, `/og/about.jpg`, `/og/work/<id>.jpg`, favicons, `icon-512.png` | Astro image endpoints | Generated at build by `scripts/build-brand-assets.ts` into `public/` (gitignored) | `og/default.png` and `favicon-32.png` byte-identical to Astro output |
| 404 | `pages/404.astro` | `src/app/not-found.tsx` (status 404, `noindex`) | status, title, robots |
| `/api/turn/`, `/api/transcribe/`, `/api/health/` | `services/studio-api` (`/turn`, `/stt`, `/health`) | `src/app/api/*/route.ts` thin handlers over `src/server/` | API guard and SSE tests |
| `/studio-lab/`, `/debug/turns` | Dev-only lab page and lab-only Worker endpoint | **Removed.** No lab or debug route exists in any build | 404 tests |

`trailingSlash: true` keeps the old URL shape. Paths without a slash return 308 to the slashed form (this also applies to `/api/*`, so the client calls `/api/turn/`).

## 2. Content

| Collection | Count | IDs | Approval |
|---|---|---|---|
| `src/content/projects/*.mdx` | 7 (0 drafts) | unchanged: clauseguard, drivemate, jarvis, learnly-ai, magnet-logger, maze-solver, podcast-flow | unchanged |
| `src/content/writing/*.mdx` | 2 (both `draft: true`) | unchanged | unchanged; no draft was marked approved or published |
| Studio knowledge entries | 0 | n/a | build fails on any entry without `approvedBy`/`approvedOn` |
| `src/content/profile.ts` | moved from `src/data/profile.ts` | n/a | content unchanged |

Validation moved from Astro's `content.config.ts` (Zod) to `src/shared/contracts/content.ts`: dependency-free validators with the same fields, defaults and cross-references, and unknown keys are rejected. The only content edit was mechanical and is in its own commit: five MDX files dropped their `import … from "@/components/mdx"` line, because the MDX components are now provided globally.

## 3. Old file → new home

### Moved (history preserved with `git mv`)

| Before | After |
|---|---|
| `src/studio/ai/protocol.ts` | `src/shared/contracts/protocol.ts` |
| `src/studio/ai/segment-stream.ts` | `src/server/conversation/segment-stream.ts` |
| `src/studio/ai/client.ts` | `src/features/studio/conversation/client.ts` |
| `src/studio/animation/visemes.ts` | `src/features/studio/animation/visemes.ts` |
| `src/studio/render/rive-adapter.ts`, `rig-contract.ts` | `src/features/studio/animation/` |
| `src/studio/audio/player.ts` | `src/features/studio/audio/player.ts` |
| `src/studio/orchestrator/reducer.ts`, `timeline.ts`, `src/studio/world/areas.ts` | `src/features/studio/engine/` |
| `src/studio/lab/main.ts` | `src/features/studio/studio-host.ts` (`mountStudio()`, listeners scoped by `AbortController`) |
| `src/studio/studio.test.ts` | `tests/studio/studio.test.ts` |
| `services/studio-api/src/turn.ts`, `prompt.ts` | `src/server/conversation/` |
| `services/studio-api/src/llm.ts`, `tts.ts` | `src/server/providers/` (Anthropic removed from `llm.ts`) |
| `services/studio-api/scripts/clean-env.mjs`, `assert-tls.ts` | `scripts/` |
| `services/studio-api/scripts/measure-lab.ts`, `measure-cartesia.ts` | `scripts/studio/` |
| `services/studio-api/measurements/latest-mock-mock.json` | `docs/studio/m1/measurements/` (dated M1 evidence) |
| `src/site.config.ts` | `src/shared/site.ts` |
| `src/lib/schema.ts` | `src/shared/seo/schema.ts` |
| `src/lib/brand/marks.ts` | `src/shared/brand/marks.ts` |
| `src/lib/content.ts` | `src/content/helpers.ts` |
| `src/data/profile.ts` | `src/content/profile.ts` |
| `art/studio/placeholder/{rive.yaml,scene.rml,.gitignore}`, `jeffrey-placeholder.riv` | `tests/fixtures/rive/` (test fixture only; never built or shown) |

### Rewritten as React (same markup, classes and behaviour)

Site chrome (`Header`, `ThemeToggle`, `Footer`, `SectionHeader`, `ContactBlock`) → `src/shared/components/site/`. MDX components (`Callout`, `Figure`, `Flow`, `Table`) → `src/shared/components/mdx/`. Work components (`ProjectFeature`, `ProjectRow`, `ProjectArtifact`, `SystemCanvas`) → `src/features/projects/components/`. Writing components (`ArticleRow`, `TableOfContents` + scroll spy, code copy, `ArticleLayout`) → `src/features/articles/components/`. `SEO.astro` → `src/shared/seo/metadata.ts` (`pageMetadata()`); `JsonLd.astro` → `src/shared/components/JsonLd.tsx` (escapes `<`).

### Retired

| File | Why |
|---|---|
| `src/components/home/{Hero,Background,Lab,AskJeffreyTeaser}.astro` | The marketing home is replaced by the studio-first root (ARCHITECTURE.md §1). Their content remains on `/work/` and `/about/`. |
| `src/components/ask-jeffrey/*` (`AskJeffrey.tsx`, `Avatar.tsx`, `preview-session.ts`, `knowledge.ts`, `types.ts`, CSS) | Text-only preview of the guide. Superseded by the studio's own conversation client; `/ask/` redirects to `/`. |
| `src/pages/**`, `src/layouts/**`, `src/content.config.ts`, `astro.config.mjs`, `src/studio/lab/StudioLab.astro` | Astro framework files. |
| `services/studio-api/` (`index.ts`, `env.ts`, `wrangler.toml`, `package.json`, lockfile, tsconfig) | Separate Worker replaced by the app's route handlers (ADR-001). |
| `art/studio/placeholder/shots/*.png`, `docs/studio/m1/*.png`, `docs/studio/a0/evidence/*.png`, `docs/studio/spikes/rive-capability-spike/screenshots/*.png` | Screenshots of the withdrawn geometric character (Jeffrey, 2026-12-12). Still in git history: `face6a5` (M1), `ddfbb9b` (A0). |
| Dependencies: `astro`, `@astrojs/*`, `prettier-plugin-astro`, `@anthropic-ai/sdk`, `wrangler` (service-local) | Framework and provider removed. |

## 4. Scripts

| Script | Status |
|---|---|
| `scripts/studio/build-corpus.ts` | Ported to the shared schema; output (`src/server/knowledge/corpus.json`, generated) is identical to the M1/A0 corpus |
| `scripts/studio/check-rig-contract.ts` | Path updates; default project is the test fixture |
| `scripts/studio/rive-sync.ts`, `rive_mesh.py`, `art/studio/rive-sync.config.json` | Unchanged (protected Learnly files still enforced) |
| `scripts/studio/measure-lab.ts`, `measure-cartesia.ts`, `evals/studio/bench.ts` | New paths, `/api/turn/`, same-origin header |
| New: `build-brand-assets.ts`, `content-files.ts`, `check-content.ts`, `check-boundaries.mjs` (with self-test), `negative-server-import.sh`, `verify-runtime.mjs` | Replace Astro's build-time checks and add the A1 gates |

## 5. Tests

| Suite | Before | After |
|---|---|---|
| Unit (Vitest) | 28 studio tests | 33: the same 28 studio tests (engine, timeline, visemes, segment stream, protocol) plus 5 content-schema tests |
| Runtime (Playwright on workerd) | A0: 41 checks | 78 checks: parity, redirects, static files, feeds, debug routes, API guards, SSE, cancellation, development state, fixture-rig engine e2e, a11y, overflow, secret canary |
| Negative build | A0 | Client import of `src/server/**` fails the build |
| Rig contract | `art/studio/placeholder` | `tests/fixtures/rive/placeholder` (v1, 12 properties) |

## 6. Dependency direction

```
app (routes, thin) ──▶ features ──▶ shared
   │                      ▲            ▲
   └──▶ server ───────────┼────────────┘
          (server-only)   │
content ◀─────────────────┘ (app and server read content; shared never does)
engine (features/studio/engine): no React, DOM, Rive, SDKs or network
```

Enforced by `scripts/check-boundaries.mjs` (66 files, 12-case self-test) and by `server-only` at build time.
