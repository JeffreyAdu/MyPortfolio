# A1: Vinext migration report (2026-12-12)

**Verdict.** The site and the studio now run as one Vinext application on local workerd, at parity with the Astro build. Every A1 gate in ARCHITECTURE.md §6 passes locally: 78 of 78 runtime checks, 33 of 33 unit tests, typecheck, content validation, import boundaries, the negative server-import build and the Rive rig contract.

**Not yet checked.** A deployed preview Worker on Cloudflare (no account access on this machine), real providers (no keys), and real devices. Nothing was deployed. Production, `main`, the domain and the live site are untouched.

**Scope.** ARCHITECTURE.md §6 A1, plus two decisions from Jeffrey on 2026-12-12, recorded in ARCHITECTURE.md §8:

- no placeholder character anywhere visible;
- visual quality is a first-class acceptance criterion.

A1 does not authorise studio expansion, and this branch adds none.

## 1. What changed

| Area | Before | After |
|---|---|---|
| Framework | Astro 7 static site, plus a separate Worker (`services/studio-api`) with its own npm lockfile | One Vinext 1.4.8 app (App Router on Vite 8.3), one Cloudflare Worker, one Yarn 4 lockfile |
| Root | Marketing landing page, with the studio lab on a separate `/studio-lab/` route | Studio-first root (`src/app/page.tsx`): AI disclosure, the studio, and direct links to every project, writing, about, résumé and contact |
| Studio art | Geometric M1 placeholder in the lab | **No character visible.** A typographic development state, and no Rive runtime fetched. `APPROVED_RIG_URL` (`src/features/studio/rig.ts`) turns the live stage on once art is approved. |
| API | `POST /turn`, `/stt`, `GET /health`, lab-only `/debug/turns` | `POST /api/turn/`, `/api/transcribe/`, `GET /api/health/` as thin route handlers over `src/server/`. No debug route exists. |
| LLM | Anthropic and OpenAI behind a provider switch | OpenAI only (Responses API, `store: false`, strict `json_schema`), plus a deterministic mock |
| Content | Astro content collections (Zod) | Framework-neutral validators (`src/shared/contracts/content.ts`) with identical fields, IDs and approval rules |
| Checks | `astro check` | `tsc`, content check, import-boundary check with self-test, negative build, runtime suite |

The full route table, the disposition of every old file, scripts, tests and dependency direction are in [INVENTORY.md](INVENTORY.md).

## 2. Verification

All commands run from the repository root through `node scripts/clean-env.mjs …`, with TLS verification on.

| Gate | Command | Result |
|---|---|---|
| Install from lockfile | `yarn install --immutable` | PASS |
| Production build | `yarn build` | PASS |
| Typecheck, content, boundaries | `yarn check` | PASS: 7 projects (0 draft), 2 articles (2 draft), 0 studio entries; 66 files within boundaries |
| Unit tests | `yarn test` | 33 / 33 |
| Rig contract | `yarn studio:rig` | v1 OK on the test fixture (12 required properties) |
| Client import of server code | `yarn test:negative` | PASS: the build fails with `'server-only' cannot be imported in client build` |
| Runtime suite on `vite preview` (workerd) | `node scripts/verify-runtime.mjs --base http://localhost:4173 --log ../preview.log --baseline-dist <astro dist>` | **78 / 78** |
| Measurement harness (headless, mock providers) | `node scripts/studio/measure-lab.ts --log ../preview.log --runs 5` | See §3 |

The runtime suite groups its checks as follows.

- **Parity with the Astro build** (baseline saved in [astro-baseline.json](astro-baseline.json)):
  - title, description, canonical, robots, OG/Twitter tags and internal links on all 12 public pages;
  - 404 page behaviour; drafts and unknown slugs return 404;
  - RSS, robots and both sitemaps are byte-identical to the Astro output.
- **Redirects:**
  - `/ask/` → `/` (308);
  - the old résumé path → `/files/jeffrey-adu-resume.pdf`;
  - trailing-slash normalisation.
- **Static files:** résumé, favicons, OG image, manifest, demo video and fonts, each with the correct content type.
- **No debug or lab surface:**
  - `/debug/turns/`, `/api/debug/turns/`, `/studio-lab/`, `/.vite/manifest.json` and `/api/stt/` all return 404;
  - `/api/health/` reports only whether each secret is bound.
- **API guards:** cross-origin 403, oversized body 413, invalid JSON 400, wrong method 405.
- **Streaming:**
  - SSE order is turn → segments → per-index audio → reply → done;
  - chunks are flushed incrementally;
  - one turn id per stream;
  - a client disconnect or fetch abort stops the server turn within 250 ms (measured: 0 ms);
  - the turn log is content-free.
- **Visitor view:**
  - the development state renders, with no canvas and no engine;
  - no `.riv` or `.wasm` is fetched.
- **Engine, using the fixture injected by the test** (it never ships):
  - WASM served as `application/wasm` with immutable caching;
  - rig contract v1 bound at runtime;
  - 13 of 13 visemes written and rendered distinctly (compared by image hash);
  - mock turn end to end on the audio clock;
  - interrupt silences audio within 80 ms and ignores late events;
  - reduced motion reaches the scene.
- **Accessibility basics on six pages:**
  - `lang` set, exactly one `h1`, skip link present;
  - no image without `alt`, no unnamed control, no duplicate id;
  - no console or hydration errors;
  - client navigation from the studio to a case study works.
- **Visual:** no horizontal overflow at 390 px on six pages. Screenshots are taken at desktop and phone widths, in light and dark themes, for review.
- **Secrets** (using a fake canary in `.dev.vars`):
  - the canary is absent from every built file, served HTML page and RSC payload;
  - no `.dev.vars` and no source maps in public assets;
  - no server code or provider endpoint in client JS;
  - no character rig in the build.

**Flakiness, stated plainly.** One full-suite run, the first after a fresh build, recorded one audio underrun on the end-to-end turn. The five runs after it recorded none. It matches a cold isolate and a cold browser. It will be watched in A2 on real devices.

## 3. Measurements (mock providers, headless Chrome, Windows 11, local workerd)

These are timings for mock providers only. They are not production benchmarks; real-provider and device numbers belong to A2.

| Metric | Value |
|---|---|
| First audible speech after submit (p50 of 5) | 1,115 ms (the mock LLM and TTS add about 980 ms of simulated latency) |
| Client overhead (audible minus first audio byte) | 126 ms |
| Viseme write lag (p50 / p95 / max, n = 1,007) | 8.3 / 15.9 / 22.9 ms |
| Frame rate while speaking (p5 / p50) | 60.0 / 60.2 fps |
| Audio underruns, inter-segment gaps | 0, all 0 ms |
| Stop latency (client); server end after abort | 80 ms; 2 ms |
| Load to Rive ready (fixture) | 2,945 ms |
| Sampler and rendering when inactive | both stop, and resume on return |

Summary: [`docs/studio/measurements/latest-mock-mock-mock.json`](../measurements/latest-mock-mock-mock.json). The harness is headless by default, and `--headed` opens a window only when someone asks for one. Its screenshots stay internal (gitignored `shots/`).

## 4. Decisions and deviations

1. **No visible placeholder (Jeffrey).** The M1 character exists only as `tests/fixtures/rive/`. Tests inject it through `window.__studioTestRig` and a routed URL. Visitors get a typographic development state. Placeholder screenshots were removed from the working tree; they remain in history (`face6a5`, `ddfbb9b`).
2. **Visual quality is an acceptance criterion (Jeffrey).** It is added to ACCEPTANCE_CRITERIA.md. The runtime suite now fails on page overflow at 390 px. Review covering both widths and both themes found and fixed three defects:
   - the oversized, empty development card;
   - mobile overflow caused by `aspect-ratio` combined with `min-height`;
   - a status label spilling out of its column on `/work/`, inherited from the Astro site.
3. **MDX `?raw` imports.** `@mdx-js/rollup` drops the query string before matching, so it also compiled `?raw` imports, and every content page returned 500. `vite.config.ts` wraps the plugin so it skips `?raw`.
4. **`trailingSlash: true`.** This preserves the old URL shape. It also 308-redirects `/api/turn`, so the client uses the slashed API paths.
5. **The `ALLOW_REAL_PROVIDERS` gate defaults to `"0"`.** Real providers stay off until the A2 spend ceiling (a Durable Object) exists. The per-isolate rate limit is a first layer only, as ADR-004 says.
6. **The content commit is separate.** Removing the `import … from "@/components/mdx"` line from five MDX files is the only change to content, and it is in its own commit. No ID, approval or prose changed.
7. **One package manager.** Yarn 4 via Corepack (as before). The services npm lockfile is gone. Yarn's age gate quarantined `openai@7.73.0`, so it is pinned at 7.71.0.

## 5. Known gaps

- **Not yet built from ADR-004:** Durable Object spend ceiling, bot protection and concurrency limits. All are A2, and all are required before real providers are enabled on a public build.
- **Not run:** a preview Worker on Cloudflare, real OpenAI and Cartesia, real devices, axe and screen-reader passes.
- **Inherited from the old site and unchanged here:** scroll-driven `.reveal` animations leave rows below the viewport transparent in full-page captures, so evidence screenshots use reduced motion. Project videos and screenshots are unchanged; Jeffrey will re-record them.
- **Developer machine:** the Anima VS Code extension still injects `NODE_TLS_REJECT_UNAUTHORIZED=0`. `scripts/clean-env.mjs` and `scripts/assert-tls.ts` contain it.

## 6. Rollback

Nothing is deployed, so rollback is a branch operation.

- **Before merge:** close the draft PR. `studio-dev` is untouched, and the Astro site and `services/studio-api` there still build as before.
- **After merge into `studio-dev`:** `git revert -m 1 <merge commit>` on `studio-dev` restores the Astro tree and the services Worker. No history is rewritten. Then:
  1. Run `yarn install`, then `(cd services/studio-api && npm install)`.
  2. Run `yarn build` (`astro check && astro build`).
- **Production:** `main` and the live deployment are not affected by this branch. The production cutover is a separate, gated decision (ARCHITECTURE.md §6).
- **Generated files:** `corpus.json`, `public/og/`, the favicons and `.cloudflare/` are regenerated by `yarn build` and gitignored, so a revert leaves nothing stale in git.

## 7. Reproduce

```sh
corepack enable
node scripts/clean-env.mjs yarn install --immutable
cp .dev.vars.example .dev.vars
node scripts/clean-env.mjs yarn build
node scripts/clean-env.mjs yarn check
node scripts/clean-env.mjs yarn test
node scripts/clean-env.mjs yarn studio:rig
node scripts/clean-env.mjs yarn vite preview --port 4173 --strictPort > ../preview.log 2>&1 &
node scripts/clean-env.mjs node scripts/verify-runtime.mjs --base http://localhost:4173 --log ../preview.log --out ../a1-evidence
node scripts/clean-env.mjs node scripts/studio/measure-lab.ts --log ../preview.log
node scripts/clean-env.mjs yarn test:negative   # overwrites the build: run yarn build again before previewing
```

The parity baseline was produced from the Astro build at `ddfbb9b`. To regenerate it, check out that commit in a worktree, run `yarn build`, and pass `--baseline-dist <worktree>/dist` to compare feeds byte for byte.
