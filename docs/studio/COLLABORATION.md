# Collaboration: Jeffrey, ChatGPT and Claude

Three contributors work on this repository. The aim is that each one can work in parallel without overwriting another's work.

## Ownership by path

| Path | Primary owner | Others |
|---|---|---|
| `src/content/studio/**`: persona, FAQ, tour narration, case-study narratives | **ChatGPT** (writes) + **Jeffrey** (approves) | Claude only fixes schema or front matter, in a separate commit |
| `src/content/projects/**`, `src/content/writing/**` | Jeffrey (production portfolio) | ChatGPT drafts by PR. **Claude does not edit these on the studio branch.** |
| `docs/studio/**` | Shared. Each document records its author in git history. | ChatGPT reviews architecture and QA |
| `evals/studio/cases/**`: eval prompts and expected behaviour | **ChatGPT** (QA) | Claude maintains the runner |
| `src/app/**`, `src/features/**`, `src/server/**`, `src/shared/**`, `scripts/**`, `tests/**` | **Claude** | ChatGPT reviews |
| `art/studio/**` (exported parts, RML, `.rev`) | Jeffrey + ChatGPT (art), Claude (RML wiring) | One writer at a time. See ASSET_PIPELINE.md §4. |
| Visual identity: character, world, typography and layout direction | **Jeffrey + ChatGPT** | Claude implements; visual quality is reviewed at every milestone, not at the end |

## Interfaces between content and code

- Content is plain Markdown with validated front matter. Code reads it only through the framework-neutral schema (`src/shared/contracts/content.ts`) and the corpus builder (`scripts/studio/build-corpus.ts`). ChatGPT never needs to touch code to change what Jeffrey AI knows or how he sounds.
- **Approval is part of the data.** An entry reaches the model only when its front matter has `approvedBy: jeffrey` and an `approvedOn` date. Drafts can be merged without going live.
- Stable ids: each entry's `id` becomes a `KnowledgeId` that citations and scene intents reference. **Renaming an id is a breaking change.** Note it in the PR.

## Branches and pull requests

- `studio-dev` is the integration branch for the studio. It branches from `astro-redesign` and never touches `main`. The Vinext migration lives on `app/vinext-migration` and merges into `studio-dev` only after review.
- Work in short-lived branches off `studio-dev`, prefixed by contributor: `content/…` (ChatGPT), `app/…` (Claude), `art/…`. Open PRs into `studio-dev`.
- A PR touches one ownership area where possible. Mixed PRs are split, with content and code in separate commits.
- Reviews:
  - Claude reviews content PRs for schema and id stability only.
  - ChatGPT reviews code PRs for architecture and QA.
  - Jeffrey approves anything that changes what Jeffrey AI says about him, and any milestone gate.

## Living tracker

The GitHub issue "Inside Jeffrey's Studio — project tracker" holds milestone status, decisions, acceptance criteria, open questions and owners. Update it when a decision is made, not after the fact.

## Rules everyone follows

- No reference photos, raw voice recordings, API keys or `.dev.vars` in the repo.
- No conversation transcripts stored anywhere.
- No invented facts. Unverified claims stay out of approved content.
- Never script-generate RML (Rive's rule). Scripts may compute data for one element, such as mesh data.
