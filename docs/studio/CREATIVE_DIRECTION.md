# Creative direction

Status: a proposal for art-direction approval. Nothing here is final until style frames are approved at gate G1 (see IMPLEMENTATION_ROADMAP.md).

## Look

**A stylised 2.5D illustration with an architectural, editorial sensibility.** Picture a well-lit design studio drawn by an illustrator who also draws technical diagrams. It should not look like a cartoon game level or a flat SaaS mascot.

- **Projection.** Mostly frontal, with gentle depth. Each area is composed as a stage: 3–5 parallax planes (foreground props, character plane, midground furniture, background wall, window or light). Depth comes from overlap, scale, value and atmospheric falloff, not from perspective tricks.
- **Shape language.** Confident silhouettes, slightly simplified real-world proportions, and restrained detail that concentrates where attention goes: the face, hands and screens. Furniture is grounded and believable (real monitor arms, cable management, a worn desk mat), not toy-like.
- **Line.** No outlines on most forms. Forms are separated by value. Thin technical linework appears only where it carries meaning: whiteboard diagrams, screen UI, blueprint overlays.
- **Colour.** The palette derives from the site's existing tokens (see `src/styles/global.css`):
  - Neutral warm-grey architecture.
  - One accent drawn from the site accent, used for "live" signals such as an active screen, the current speaker, or interactive hotspots.
  - Skin and denim kept natural.
  - Lighting does most of the work: a cool window key light, warm practical lamps, and monitor glow as rim light on Jeffrey.
- **Gradients.** Used for light falloff only, never as decoration. Most fills are flat values with one soft shadow and one highlight. Where the Rive Renderer allows, use feathered vector shadows rather than gradient blobs.
- **Texture.** A subtle paper or grain overlay at very low opacity, so the art does not read as vector-clean. It is disabled under reduced motion only if it animates.
- **Typography in the world.** Screen and whiteboard text uses the site's Geist and Geist Mono. Real content from case studies appears on monitors as legible, short labels, never as lorem ipsum.

**Avoid:**

- Bean-shaped mascots or oversized heads.
- Purple-to-blue gradient "AI" glows.
- Floating isometric islands.
- Emoji-style faces.
- Stock tech-dashboard textures.
- Generic illustration-kit people.

## Jeffrey (character)

- **Likeness first.** He should be recognisable to people who know him, from approved photographic references only. The stylisation level matches the environment: simplified planes, keeping his face shape, hairline, brow, eye shape, nose width, lips, skin tone and build.
- **Wardrobe:**
  - Dark hoodie. A charcoal or near-black value that still separates from the background. Drawstrings and a kangaroo pocket are useful secondary-motion elements.
  - Mid-blue jeans.
  - Black shoes.
  - No logos.
- **Proportions.** About 7 heads tall, so gestures read clearly at small canvas sizes without becoming chibi.
- **Acting style.** Calm, warm, precise:
  - Gestures are economical. Open palms for explanations, a pointing hand to direct attention to an artefact, a slight forward lean when listening.
  - No exaggerated cartoon squash.
  - Timing is natural, with small anticipations and soft settles.
- **Required views for the vertical slice:**
  - Front three-quarter (primary).
  - Head turn range of about ±20° within that view (achievable with a mesh rig).
  - A seated variant at the workstation.
  - Full side and back views are deferred: they need separate drawings.

### Reference handling

- References are supplied and approved by Jeffrey.
- **Source photos are not committed to the public repository.** They live in private storage. The repo holds only the derived, approved character art.
- Record which photos were used and that Jeffrey approved the likeness: `art/studio/character/REFERENCES.md`, listing names only.

## Areas (full set, built after the vertical slice is approved)

| Area | Signature detail | Interaction |
|---|---|---|
| Workstation (**vertical slice**) | Two monitors (code and a system diagram), a mechanical keyboard, a notebook with sketches, an ergonomic chair | Jeffrey sits or stands; screens show the current project |
| Monitor wall | 3–4 screens with real demo footage from `public/media/` | Opens case-study videos |
| AI research corner | Shelf of papers, a small rack, a sticky-note pipeline (ingest → chunk → embed → retrieve) | Retrieval and agents explainers |
| Architecture whiteboard | Hand-drawn diagrams that draw on, bound to case-study data | Step-through of a system |
| Project exhibition | Plinths with physical metaphors per project (e.g. a stack of lecture notes for Learnly) | Opens case studies |
| Conversation lounge | Two armchairs and a low lamp | Open Q&A, contact handoff |

## Motion principles

- **The idle never freezes:** breathing, weight shifts every 6–10 s, blinks at irregular 2–6 s intervals, occasional glances.
- **Eyes lead the head, and the head leads the body.** A look-at chain with lag.
- Gestures land on **stressed words** (from word timestamps), not on fixed timers.
- Camera moves between areas are slow eased pans (600–900 ms). Under reduced motion they become **cross-fades**, with no parallax.
- Screens update with short type-on or wipe transitions. Nothing blinks or bounces.

## Sound

- Speech in Jeffrey's (synthetic, labelled) voice.
- Optional, off-by-default room tone and soft UI ticks.
- Never autoplay sound. Audio starts only after a visitor action.

## Where human artistic work is essential

See CHARACTER_RIG.md §8 and ASSET_PIPELINE.md. Production is in-house first (Jeffrey + ChatGPT art). Human judgement, not automation, owns:

- The likeness.
- Style frames.
- Layered character art.
- Mesh and weights.
- Acting passes.
- Environment painting.

Engineering, including AI-assisted RML editing, owns state machines, data binding and integration.
