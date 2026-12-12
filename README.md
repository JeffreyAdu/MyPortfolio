# jeffreyadu.com

Source for [jeffreyadu.com](https://jeffreyadu.com): Jeffrey Adu's engineering portfolio, case studies and long-form writing, built around **Inside Jeffrey's Studio**.

One application: React + TypeScript on [Vinext](https://vinext.dev) (the Next.js App Router API on Vite), deployed as a single Cloudflare Worker. Static pages, MDX content and the studio's same-origin API routes ship together. The architecture is recorded in [docs/studio/ARCHITECTURE.md](docs/studio/ARCHITECTURE.md).

## Develop

Requires Node ≥ 22.12 and Yarn 4 (via Corepack).

```sh
corepack enable
yarn install
cp .dev.vars.example .dev.vars   # local, gitignored; providers stay mocked by default
yarn dev       # Vite dev server; drafts are visible in dev
yarn build     # generates corpus + brand assets, then builds the Worker and client
yarn preview   # serves the production build in local workerd (http://localhost:4173)
```

If your editor injects `NODE_TLS_REJECT_UNAUTHORIZED=0` (the Anima VS Code extension does), run commands through `node scripts/clean-env.mjs <command>`. It removes the override so TLS verification stays on.

## Checks

```sh
yarn check          # tsc, content validation, import-boundary rules
yarn test           # Vitest: studio engine, protocol, content schema
yarn test:runtime   # against a running preview: parity, redirects, feeds, API guards, SSE, a11y, e2e, secret canary
yarn test:negative  # a client import of a server module must fail the build
yarn studio:rig     # Rive rig contract (needs the Rive CLI)
```

CI runs install, build, check and test. It deploys nothing.

## Structure

```
src/
  app/                       Routes: studio-first root, work, writing, about, contact,
                             api/{turn,transcribe,health}, rss.xml, robots.txt, sitemaps
  features/
    studio/                  Studio client: components, engine, animation (Rive adapter,
                             rig contract), audio clock, conversation client
    projects/ articles/      Listing and detail building blocks
  server/                    Server-only: conversation orchestration, providers
                             (OpenAI, Cartesia, mocks), knowledge corpus, security
  shared/                    Contracts (wire protocol, content schema), SEO, brand,
                             site config, reusable UI (site chrome, MDX components)
  content/                   projects/*.mdx, writing/*.mdx, profile.ts, loader
  styles/                    Design tokens, base, prose, fonts
scripts/                     Build, check and studio helpers
tests/                       Unit tests and the Rive test fixture
evals/studio/                Grounding and behaviour evals
public/                      Résumé, media, fonts, static headers
```

Import rules are enforced by `scripts/check-boundaries.mjs`: routes stay thin, client code never imports `src/server`, and `shared` depends on nothing above it.

## Writing content

Front matter is validated by `src/shared/contracts/content.ts` at build time and by `yarn check`. Unknown keys are errors.

**Article:** add `src/content/writing/<slug>.mdx` with `title`, `description`, `pubDate`, optional `updatedDate`, `tags`, `canonicalUrl` (omit: this site is the original), `draft`, `announce`, `cover`/`coverAlt`, `ogImage`, `relatedProjects`, `toc` and `syndication` (Medium/DEV/LinkedIn URLs, shown as "Also published on").

**Project:** add `src/content/projects/<slug>.mdx` with `title`, `description`, `problem`, `role`, dates, `status`, `technologies`, `featured`/`order`, `cover`/`coverAlt`, `video`, `links`, `outcomes` and `relatedWriting`.

`Flow`, `Figure`, `Callout` and `Table` are available inside MDX without an import.

## The studio

The root page is the studio. Until Jeffrey approves professional character artwork, it shows a typographic development state and loads no Rive runtime; `APPROVED_RIG_URL` in `src/features/studio/rig.ts` switches the live stage on. The engine, audio clock, rig contract and lip-sync are tested against a fixture rig in `tests/fixtures/rive/` that never ships. Real providers are off unless `ALLOW_REAL_PROVIDERS=1`; secrets are Cloudflare secret bindings, never client variables.
