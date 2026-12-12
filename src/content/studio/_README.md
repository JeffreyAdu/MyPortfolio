# Studio knowledge (`src/content/studio/`)

Owner: ChatGPT (content), reviewed and approved by Jeffrey. See `docs/studio/COLLABORATION.md`.

Everything Jeffrey AI may say about Jeffrey comes from here or from the
`projects` collection. Nothing in this folder is published on the site; it is
compiled into the Worker's prompt by `scripts/studio/build-corpus.ts`.

## One file per fact cluster

```md
---
title: "How Jeffrey approaches ingestion pipelines"
kind: fact          # fact | faq | persona | boundary
approvedBy: jeffrey # REQUIRED before the entry is used. Omit while drafting.
approvedOn: 2026-12-11
related: ["learnly-ai"]   # optional project slugs
---

Plain prose. Short paragraphs. No markdown tables, no links needed.
```

- The knowledge id is `studio:<file name without .md>`. Project ids are `project:<slug>`.
- **Unapproved entries are ignored** by the corpus builder. Drafting is safe.
- Do not invent outcomes, metrics, clients or dates. If it is not verified, leave it out.
- No private client information, no contact details beyond what the site already shows.
- `persona` entries describe how Jeffrey talks (tone, phrases he uses or avoids), not facts.
- `boundary` entries describe topics Jeffrey AI should decline or redirect.
- Files starting with `_` are ignored.
