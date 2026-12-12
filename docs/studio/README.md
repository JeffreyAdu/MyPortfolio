# Inside Jeffrey's Studio: documentation

**Current architecture (approved 2026-12-12): [ARCHITECTURE.md](ARCHITECTURE.md).** Studio-first, Vinext/React on Cloudflare Workers, one application, OpenAI + Cartesia. This supersedes conflicting framework, routing, provider and repository-layout decisions in older documents; historical M1 evidence remains unchanged.

| Document | What it covers |
|---|---|
| [PRODUCT_VISION](PRODUCT_VISION.md) | Why, for whom, principles, non-goals |
| [CREATIVE_DIRECTION](CREATIVE_DIRECTION.md) | Look, character, areas, motion |
| [TECHNICAL_RESEARCH](TECHNICAL_RESEARCH.md) | Verified findings: Rive CLI/RML, runtime, Cartesia, Web Audio, LLM |
| [CHARACTER_RIG](CHARACTER_RIG.md) | Skeleton, layers, view-model contract, visemes |
| [ASSET_PIPELINE](ASSET_PIPELINE.md) | Separated SVG/PNG parts to a rig; Editor vs RML operations |
| [SCENE_ORCHESTRATOR](SCENE_ORCHESTRATOR.md) | Embodied agent: world state, intents, timeline |
| [AI_ARCHITECTURE](AI_ARCHITECTURE.md) | Turn pipeline, OpenAI structured output, grounding, safety |
| [ENVIRONMENT_RENDERING](ENVIRONMENT_RENDERING.md) | Rive-only 2.5D environment strategy: camera, depth, navigation, lighting, assets |
| [ENVIRONMENT_ART_PRODUCTION](ENVIRONMENT_ART_PRODUCTION.md) | Approved artwork to interactive Rive assets: modular PNG/WebP/SVG, placement manifest, regression tests |
| [RIVE_MCP_CAPABILITIES](RIVE_MCP_CAPABILITIES.md) | What the Rive Desktop MCP can and cannot do; experiments; asset workflow |
| [IMPLEMENTATION_ROADMAP](IMPLEMENTATION_ROADMAP.md) | Structure, milestones, gates, decisions, risks |
| [ACCEPTANCE_CRITERIA](ACCEPTANCE_CRITERIA.md) | What the vertical slice must prove |
| [COLLABORATION](COLLABORATION.md) | Who owns which paths; branch and review rules |
| [M1_REPORT](M1_REPORT.md) | M1 talking-placeholder slice: measurements, rig contract, limitations (historical) |
| [a0/A0_REPORT](a0/A0_REPORT.md) | Vinext compatibility spike: what passed, caveats, reproduction |
| [a1/A1_REPORT](a1/A1_REPORT.md) | Vinext migration: verification, decisions, rollback |
| [a1/INVENTORY](a1/INVENTORY.md) | Routes, content, scripts, tests and where every old file went |
| [spikes/](spikes/) | Reproducible capability spikes |
