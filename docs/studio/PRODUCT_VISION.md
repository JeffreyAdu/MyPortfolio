# Inside Jeffrey's Studio: product vision

## One sentence

Inside Jeffrey's Studio is an explorable, illustrated engineering studio. Visitors meet an animated AI representation of Jeffrey, walk through his work as guided case studies, and ask him questions he answers only from approved material.

## Why it exists

The conventional portfolio (`/`, `/work/`, `/writing/`) already answers "what has Jeffrey built?". The studio answers two different questions:

- **How does Jeffrey think?** Architecture boards, trade-offs, and the reasoning behind each system.
- **What is it like to work with him?** A conversation, in his voice, grounded in his real work.

It is also a working case study. A realtime, multimodal, grounded AI system is the kind of thing Jeffrey builds, so the studio demonstrates the skill it describes.

## Audiences

| Visitor | Arrives wanting | The studio gives them |
|---|---|---|
| Hiring manager or recruiter (2–5 min) | Signal fast | A 60-second guided greeting, then a jump to the most relevant case study |
| Engineer or technical lead | Depth | The architecture whiteboard, case-study walkthroughs, and pointed questions to Jeffrey AI |
| Potential client or collaborator | Fit and trust | Plain-language answers, clear limits, and a direct contact handoff |
| Curious visitor | Delight | Free exploration and interaction details |

## Principles

1. **Studio-first, never studio-only.** *(Revised 2026-12-12 by [ARCHITECTURE.md](ARCHITECTURE.md): previously "the conventional portfolio stays primary" with the studio at `/studio/`.)* The root opens the studio. Every fact in it links back to an indexable page, and projects, writing, résumé and contact are one click away without the tour or the AI. Nothing important is available only inside the canvas.
2. **Honest by construction.**
   - Jeffrey AI says it is an AI representation in its first line and in persistent UI.
   - It answers personal and professional questions only from approved content and cites that content.
   - It says "I don't have that in my approved material" rather than guessing.
   - It never invents outcomes, metrics or client details.
3. **Text is first-class.** Every spoken line has captions and a transcript. Voice and microphone are opt-in. The whole experience works muted, with a keyboard, and with reduced motion.
4. **Craft over quantity.** One area that feels finished beats six that feel generated. That is why the vertical slice comes first.
5. **The AI directs, the code decides.** The model proposes scene intents from a closed vocabulary. Deterministic code validates them and decides what actually plays.

## Experience outline (full vision, not the first milestone)

- **Arrival.** The studio at dusk. Jeffrey at the workstation turns, notices the visitor, and greets them (pre-generated line). Choices: *Take the tour* · *Look around* · *Just ask me something*.
- **Guided tour.** Jeffrey walks between areas and narrates pre-generated lines. Visitors can interrupt at any point to ask a question, then resume.
- **Areas:**
  - Workstation: current work.
  - Multi-monitor wall: live demos and video.
  - AI research corner: retrieval and agents.
  - Architecture whiteboard: system diagrams drawn on.
  - Project exhibition: case-study plinths.
  - Conversation lounge: open Q&A.
- **Free exploration.** Click or tab between hotspots. Jeffrey reacts to where you look, and joins you when you ask a question.
- **Handoff.** Every case study and answer links to the canonical page. The lounge ends with contact options.

## Non-goals (for now)

- Full-duplex, always-listening voice.
- Free 3D camera movement.
- Multiplayer.
- Generated imagery at runtime.
- Answering questions outside Jeffrey's approved material: general coding help, opinions on people or companies, private client details.

## Success measures

The numbers come from ACCEPTANCE_CRITERIA.md and real-device testing:

- Share of studio visitors who reach a canonical case-study page.
- Median session length. Questions asked per session.
- Groundedness: 0 unsupported factual claims in the evaluation set. Every factual answer cites a source.
- Abandonment during "thinking" (a proxy for latency).
- No regressions on content pages: Lighthouse scores, and no studio code in their bundles.
