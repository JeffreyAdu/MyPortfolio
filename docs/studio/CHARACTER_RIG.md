# Character rig: Jeffrey

This document defines the runtime contract (§3), which engineering depends on, and the rig design (§1–2, §4–6), which the rigger owns. The contract has to stay stable. The rig behind it can change.

## 1. Construction

- **In-house first (decision 2026-12-11).** Jeffrey and ChatGPT produce separated PNG/SVG parts. Claude assembles the rig in RML, with scripted limb meshes (`scripts/studio/rive_mesh.py`). Jeffrey refines faces, weights and acting in the Rive Editor. [ASSET_PIPELINE.md](ASSET_PIPELINE.md) lists which operations need the Editor, and the quality gate before outside help is considered.
- Body parts are separate images or vector groups. Parts that deform (torso and hoodie, neck, face, hands, sleeves) get meshes skinned to bones. Rigid parts (shoes, phone, mug) are parented to bones without a mesh.
- Each mesh vertex can have at most 4 bone influences, with weights summing to 255. Prefer 1–2 influences and parent-first weighting.

## 2. Skeleton (front three-quarter view)

```
Root (ground contact, x/y locomotion)
└─ Hips
   ├─ Spine1 ─ Spine2 ─ Chest
   │  ├─ Neck ─ Head
   │  │   ├─ FaceTurn (sideways slide bone for ±20° turn)
   │  │   ├─ Jaw
   │  │   ├─ Brow_L, Brow_R
   │  │   └─ Hood (secondary)
   │  ├─ Clavicle_L ─ UpperArm_L ─ Forearm_L ─ Hand_L ─ (Fingers as 2–3 pose groups)
   │  └─ Clavicle_R ─ UpperArm_R ─ Forearm_R ─ Hand_R ─ …
   │  └─ Drawstring_L, Drawstring_R (secondary; Rotation/Distance constraints with lag)
   ├─ Thigh_L ─ Shin_L ─ Foot_L ─ Toe_L
   └─ Thigh_R ─ Shin_R ─ Foot_R ─ Toe_R
Targets: HandTarget_L/R, FootTarget_L/R, LookTarget, HipTarget (seat)
```

Constraints:

| Constraint | Setting |
|---|---|
| Arm IK | 2-bone (`parentBoneCount=1`) to `HandTarget_*`. Lets gestures point at world positions, such as a monitor or the whiteboard. |
| Leg IK | 2-bone to `FootTarget_*`, so feet stay planted during weight shifts and sitting. |
| Head aim | 1-bone look-at IK (`parentBoneCount=0`) on `Head` toward `LookTarget`, at strength around 0.4. Neck and chest take smaller shares through Rotation constraints. |
| Eyes | Driven by a Joystick bound to `lookX`/`lookY` (spike-verified). Eye whites are clipped to the eye shape. |
| Secondary motion | Drawstrings and hood use Rotation/Distance constraints with partial strength, giving cheap follow-through. |

## 3. Runtime contract (view model `Jeffrey`)

The application talks to the character **only** through this view model. No code touches node, bone or animation names. The contract is code: [`src/features/studio/animation/rig-contract.ts`](../../src/features/studio/animation/rig-contract.ts). `yarn studio:rig [<art project>]` checks a rig against it, and fails on any missing or renamed required property or enum value.

The test fixture rig and the production character must both pass the check. That is what makes the artwork replaceable without code changes ([M1_REPORT.md](M1_REPORT.md) §2). *(2026-12-12: the M1 geometric placeholder was withdrawn from every visible surface at Jeffrey's request. It survives only as the engine test fixture in `tests/fixtures/rive/` and never ships.)*

### 3.1 v1 (required, enforced)

| Property | Type | Values | Notes |
|---|---|---|---|
| `behaviour` | enum | `idle`, `listening`, `thinking`, `speaking` | Body behaviour layer |
| `attention` | enum | `visitor`, `monitor`, `whiteboard`, `exhibit`, `away` | Moves LookTarget to authored anchors |
| `expression` | enum | `neutral`, `warm`, `curious`, `focused`, `amused`, `apologetic` | Face layer |
| `viseme` | number (int) | 0–12, see §5 | Mouth layer. Written only on change. |
| `lookX`, `lookY` | number | −1..1 | Eye offsets (joystick) on top of `attention` |
| `reducedMotion` | boolean | | Disables sway and secondary motion; 3-shape mouth |
| `wave`, `point`, `openPalms`, `nod` | trigger | | Upper-body one-shots |
| `gestureFinished` | trigger (output) | | Fired by the rig (`StateMachineFireTrigger`, atEnd). The orchestrator waits on it, never on a timer. |

### 3.2 v2 (planned, optional until promoted)

A rig may expose any of these. If it does, the checker validates their types and values. Code must treat each one as absent until the rig provides it.

| Property | Type | Values | Notes |
|---|---|---|---|
| `moveSpeed` | number | 0–100 | Fraction of the authored walk speed. The rig blends idle → walk on it. |
| `facing` | enum | `s`, `sw`, `w`, `nw`, `n`, `ne`, `e`, `se` | The drawn view to present. The artist may draw a subset and mirror; missing views fall back to the nearest. |
| `posture` | enum | `standing`, `sitting` | The rig owns the transition clips |
| `postureSettled` | trigger (output) | | Fired when a posture or facing change has settled |
| `interaction` | enum | `none`, `typeAtKeyboard`, `pickUpNotebook`, `writeOnWhiteboard`, `presentToScreen` | Selects the interaction clip for the current spot |
| `interact` | trigger | | Plays the selected interaction |
| `interactionFinished` | trigger (output) | | |
| `countOnFingers`, `shrug`, `headTilt` | trigger | | Remaining gestures |
| `expressionIntensity`, `mouthOpen` | number | 0–100 | Refinements |
| `footstep` | trigger (output) | | Optional, for footstep audio |

### 3.3 Locomotion and environment model (why v2 looks like this)

- **Position is never a rig property, and never the LLM's.**
  - The LLM asks for `goTo(spot)`.
  - The orchestrator validates the spot against the world (SCENE_ORCHESTRATOR.md §3).
  - A deterministic path planner walks an **authored graph** of spots and waypoints per area.
  - The host moves the character's root along that path.
- **No foot sliding.** The host moves the root at `moveSpeed/100 × strideSpeed`. `strideSpeed` is a per-rig constant in pixels per second at scale 1, measured from the walk cycle and stored next to the `.riv`. The rig only animates the legs in place.
- **Turning.**
  - The host derives `facing` from the path direction, quantised to 8 sectors.
  - The rig owns the turn transitions and fires `postureSettled` when a turn ends.
  - The host waits for it before walking off.
- **Sitting and interactions.**
  - Seat, keyboard, notebook and whiteboard contact points are authored **in the studio scene** as anchors next to the spot, not passed in as numbers.
  - The host aligns the root to the spot's anchor. The rig's foot and hand IK targets are keyed relative to the root in its clips.
- **Depth (2.5D).** The scene supplies scale and draw order from the root's floor position, using an authored depth curve. The rig is drawn once at scale 1.
- **Layering.**
  - Locomotion owns hips, legs and root (§4.1).
  - Gestures and speech own the upper body and face.
  - So Jeffrey can talk and gesture while walking, and a gesture never fights the walk cycle.

Contract rules:

- Names are camelCase, with no Luau keywords (Rive naming rules).
- **Renaming or removing a v1 property is a breaking change.** Promoting a v2 property to required is additive.

## 4. State machine layers

Each layer is independent. When two layers key the same property, the later layer wins, so layers are ordered from body to face.

1. **Locomotion:** idle ↔ walk (1D blend on `walkSpeed`), sit ↔ stand. Owns hips, legs and root.
2. **Body behaviour:** idle, listening (lean in, stillness), thinking (weight back, hand to chin), speaking (small rhythmic torso motion). Owns spine and chest.
3. **Upper-body gestures:** additive one-shots fired by triggers. They return to the behaviour pose on exit time and fire `gestureFinished`. Own arms, using IK targets.
4. **Breath:** always-on loop. Reduced-motion variant.
5. **Head and look:** the `attention` anchors feed LookTarget, plus a joystick for the eyes.
6. **Blink:** an irregular loop (three blink animations of different spacing, chosen at random).
7. **Expression:** brows, eyelids and cheeks, through a blend on `expressionIntensity`, per `expression` state.
8. **Mouth (visemes):** `AnyState` → viseme states, with transitions of 30–60 ms (spike-verified pattern). Owns the jaw and mouth art only.

## 5. Viseme set and IPA mapping

Cartesia phoneme timestamps use IPA ([TECHNICAL_RESEARCH](TECHNICAL_RESEARCH.md) §4). The set has 13 mouth shapes, a standard size for stylised characters:

| # | Viseme | IPA phonemes (General American) |
|---|---|---|
| 0 | `rest` | silence, pauses |
| 1 | `AA` (open) | ɑ, a, æ, ʌ, aɪ*, aʊ* |
| 2 | `EH` (mid spread) | ɛ, e, eɪ*, ə, ɚ, ɝ |
| 3 | `IY` (wide) | i, ɪ, j |
| 4 | `OW` (round) | o, oʊ*, ɔ, ɔɪ* |
| 5 | `UW` (tight round) | u, ʊ, w |
| 6 | `MBP` (closed) | m, b, p |
| 7 | `FV` (lip to teeth) | f, v |
| 8 | `TH` (tongue) | θ, ð |
| 9 | `L` (tongue up) | l |
| 10 | `CDGK` (generic consonant) | t, d, n, k, ɡ, ŋ, h, ʔ, ɾ |
| 11 | `SZ` (teeth together) | s, z |
| 12 | `CHJ` (pursed) | ʃ, ʒ, tʃ, dʒ, ɹ |

`*` Diphthongs split at their midpoint into their two component shapes. Stress marks (ˈ ˌ) and length marks are ignored.

**The map is data** (`src/features/studio/animation/visemes.ts`), not hard-coded in the rig. It is unit-tested against the phoneme inventory documented by Cartesia.

### Lip-sync scheduling rules

These are tuned by eye during the vertical slice.

- **Anticipation.** Switch to each viseme about 40 ms before the phoneme's start. Bilabials (`MBP`) switch about 60 ms early, because closed lips must be visible before the plosive.
- **Merge short sounds.** Phonemes shorter than about 45 ms merge into a neighbour (preferring the more visible shape), which avoids chatter.
- **Bilabial closure must be held for at least 1 frame** (about 16 ms), even when merged, so "b/m/p" always reads.
- Return to `rest` for pauses longer than about 150 ms. Shorter gaps hold the previous shape.
- **Reduced motion:** collapse to 3 shapes (`rest`, `open` = 1/2/4, `closed` = 6/7). Or turn lip sync off if the visitor prefers.
- **Clock:** cues are evaluated against the audio clock only (AI_ARCHITECTURE.md §5).

## 6. Expressions and gestures from semantics

The LLM never names bones or animations. It emits intents (`expression: "curious"`, `gesture: "point", target: "whiteboard"`). The orchestrator maps intents to triggers and decides timing: it aligns a gesture to a stressed word using word timestamps, and skips it if another gesture is still running or if reduced motion is on.

## 7. Source control

```
art/studio/character/
  jeffrey.rev                 Editor source of truth for art, mesh and weights (binary, Git LFS)
  rive/                       `rive create --from-rev` decompile: rive.yaml, *.rml, assets/
                              (diffable; state machine and view model edits happen here)
  REFERENCES.md               which approved photos were used (no photos in repo)
  CHANGELOG.md                contract changes and art revisions
jeffrey.riv                 runtime export, imported by src/features/studio/rig.ts
                              (APPROVED_RIG_URL) once Jeffrey approves the artwork
```

**Ownership protocol.** There is no merge between Editor and RML, and `rive pull` overwrites the local files. Only one side may be "checked out" at a time:

1. The artist works in the Editor and exports a `.rev`.
2. Engineering runs `rive create --from-rev` (or `rive pull`) and commits.
3. Engineering edits state machines and the view model in RML, then verifies with screenshots and `--data-dump`.
4. Engineering runs `rive push`. The artist reviews in the Editor.

Every handoff is a commit. The rule from Rive's own `AGENTS.md` applies: **never generate RML with a script.**

## 8. Human refinement required

| Task | Who (in-house first) | Why it cannot be automated well |
|---|---|---|
| Likeness design and turnaround sheet | Jeffrey + ChatGPT concepts, approved by Jeffrey | Likeness judgement. No auto-trace exists in the CLI. |
| Layered production art | Jeffrey + ChatGPT | Craft quality and consistent style |
| Mesh topology and weights | Script for limbs; Editor Auto Weights + hand fixes for face, hair and cloth | Mesh quality decides how parts deform. The CLI has no weighting tools. |
| Acting passes: idle, listen, think, gestures | Claude blocking in RML, Jeffrey polishes in the Editor | Timing and personality |
| Viseme mouth shapes for his face | Jeffrey + ChatGPT art | Lip-sync readability is judged by eye |
| Final lip-sync offset tuning | Jeffrey + Claude, on real devices | Perceptual |

Engineering, including AI-assisted work, owns the RML state machines, the data contract, verification, integration and performance.

## 9. Open questions for the rigger

- Do we need one drawn view or two (three-quarter left and right, or a mirror)? Mirroring a likeness can look wrong, because hair parting and facial asymmetry flip with it.
- Seated pose: the same rig with leg IK, or a separate seated artboard swapped as a nested artboard?
- Should hand shapes be swapped images (simpler, crisper) or meshed fingers?
