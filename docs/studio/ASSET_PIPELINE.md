# Character asset pipeline: separated SVG and raster parts to a Rive rig

Status: investigated 2026-12-11 with Rive CLI 1.14.1. This is the evidence for producing the character ourselves (Jeffrey + ChatGPT art, Claude integration) before deciding whether to bring in an illustrator.

Reproduce it from [`spikes/asset-pipeline-spike/`](spikes/asset-pipeline-spike/README.md).

## 1. What was tested

| Step | Result | Tag |
|---|---|---|
| Raster part (PNG, transparent background) declared as `<ImageAsset file="…">` | The build picks it up by extension. | verified |
| A skinned `Mesh` on that image, computed by [`scripts/studio/rive_mesh.py`](../../scripts/studio/rive_mesh.py) and **patched into one `<Mesh>` element** | Builds. Rest pose differs from the unmeshed image by **0.04 % of pixels** (edge resampling only). The guide's pass bar is "no pixel moved, apart from resampling". | verified |
| Bend at the elbow, about 35° and about 70° | Volume holds. The cuff band stays rigid because the blend sits off it. The outer elbow is slightly faceted at 70°, which needs one more joint row or a helper bone for production. | verified, see screenshots |
| Mesh audit: 27 vertices against a budget of 33, 14 opaque px outside the mesh, 5.5 % transparent area, median minimum triangle angle 31°, 0 triangles under 20° | Passes Rive's published mesh checks. | verified |
| Round trip: RML → `--rev` (Editor file) → `rive create --from-rev` → render | Vertices, triangles and weights survive unchanged. **0 of 240,000 pixels differ** at the 70° pose. | verified |
| SVG part converted by `rive svg` | Converts to editable `Shape`/`PointsPath` (`CubicDetachedVertex`), with gradients and strokes. `<text>` is dropped with a warning. The output artboard lacks a layout style (one warning). | verified |
| Skinning an SVG-derived vector path | Possible in the format (`CubicWeight` with in/out handles). Not yet scripted or tested. | docs |
| PSD with layers (`LayeredAsset` / `LayerImageAsset`) | The build decodes 8-bit RGB layers directly from the PSD. | docs, not tested |

## 2. Recommended format per part

| Part type | Format | Why |
|---|---|---|
| Painted, textured parts: face base, hair, hoodie body, jeans, shoes | **Raster PNG per part**, exported at 2× display size, drawn **straight / neutral** | Keeps the painterly quality. Meshes deform it. Mesh data can be scripted. |
| Parts that change shape rather than bend: mouth shapes, eyelids, brows, hand poses | **SVG → `rive svg` → vector**, or one PNG per pose swapped by state | Visemes are pose swaps, not deformations. Vectors stay crisp at any DPR. |
| Flat UI and graphic props: monitors' content, whiteboard diagrams, signage | SVG → vector | Bindable, animatable, tiny files |
| Rigid props: mug, keyboard, chair parts | PNG, no mesh, parented to a node or bone | A mesh is wasted on a part that never changes shape. |

### Art preparation rules for Jeffrey and ChatGPT

These come from the Rive rigging guidance and the spike.

1. Separate every part that moves independently. Paint **hidden overlap** under each joint (a shoulder continues under the sleeve) so no background shows when it bends.
2. Draw limbs **straight**: the middle of their bend range, not posed.
3. Use transparent backgrounds and clean alpha. The mesh outline follows alpha above 10 %.
4. Use the same light direction and the same palette across all parts. Shadows that cross part boundaries go on separate multiply layers.
5. Export at **2× the largest on-screen size**. Use consistent pixel density across parts.
6. Follow the naming convention `jeffrey_<region>_<part>_<side>.png` (e.g. `jeffrey_arm_forearm_l.png`). Drawn bands (cuffs, hood edge, waistband) stay inside one part.
7. Keep the source files outside the repository, as agreed: reference photos and voice recordings are never committed. The **exported parts** are committed to `art/studio/character/parts/`.

## 3. Operations and who does them

| Operation | RML / script (Claude) | Rive Editor (manual) | Notes |
|---|---|---|---|
| Import PNG parts, place them, set draw order | ✅ | optional | Draw order in RML is first sibling on top. |
| Convert SVG parts to vectors | ✅ `rive svg` | ✅ import | |
| Bone hierarchy, lengths, constraints (IK, look-at, distance) | ✅ | optional fine-tuning | Spike-verified |
| **Mesh outline, triangles and weights for limbs and torso** | ✅ `rive_mesh.py` (limbs now; torso next) | **review and fix** | Script output passes Rive's audit. The Editor is used to *look* and nudge. |
| **Face mesh (depth-weighted head turn, eyelid and lip lines with forced edges)** | possible, but expensive to get right | **✅ recommended: Auto Trace + Auto Weights, then hand-paint weights** | Highest quality risk. A face turn needs a ring of vertices on the drawn edge and depth weights (rigging guide "A head turn from a front drawing"). |
| Hair and cloth secondary motion meshes | partial | **✅ manual weight painting** | Up to 4 influences per vertex, judged by eye |
| **Weight painting corrections after pose tests** | – | **✅ manual** | The CLI has no weight paint. The script's numbers are a starting point. |
| Animation keys (idle, listen, think, gestures) | ✅ blocking and timing passes | **✅ acting polish** (graph editor, easing by eye) | Reviewed by eye in the Editor timeline |
| Viseme pose drawing (13 shapes) | – | **✅ drawing or tweaking** | Art |
| State machines, layers, view model, data binding | ✅ owned in RML | read-only review | Spike-verified |
| Verification (`--verify`, `inspect`, screenshots, `--data-dump`, pose tests) | ✅ | – | Automatable in CI |
| Publish signed `.riv` | ✅ `--publish` | ✅ export | Cadet workspace verified (§5) |

**Manual Editor intervention is required for:**

1. Face meshing and weights.
2. Weight painting fixes after pose tests.
3. Viseme and expression drawings.
4. Final acting polish.
5. Visual approval.

Everything else can be scripted or written in RML.

## 4. Round-trip protocol (one writer at a time)

The link between the editor and Git is the CLI's own cloud sync (`rive push` / `rive pull`, linked through `push:` in `rive.yaml`). `scripts/studio/rive-sync.ts` (`yarn studio:sync`) wraps it, because `rive pull` overwrites local files and `rive push` replaces the remote file, both without checks.

```
RML project in Git ──yarn studio:sync push──▶ Rive file in the "Jeffrey Studio" project
     ▲                                                │  visual work in the web/desktop editor
     │                                                ▼
     └── commit ◀── review git diff ◀── yarn studio:sync pull
```

| Guard | What it prevents |
|---|---|
| Git must be clean in the project folder before a pull or push | Losing uncommitted RML. Every editor change lands as a reviewable, revertible `git diff`. |
| Remote drift check: `.rive-sync.json` stores a hash of the remote file (in pulled form) after every sync. `push` pulls the remote into a temp folder first and refuses if it changed. | Overwriting editor work nobody has pulled yet |
| Scope: `art/studio/rive-sync.config.json` lists `allowedProjects` (only the dedicated studio project) and `protectedFiles` (the Learnly scenes, the earlier "Jeffrey Character" and "Design Work with Claude" files, untitled files) | Touching existing artwork. The CLI cannot create Rive projects, so the studio project is created once in the editor and its id is added to the allow-list. |

Rules:

- One writer at a time. Before editing in the editor, sync. After editing, `pull` and commit before any RML work resumes.
- **Never** re-run a generator over the whole RML. `rive_mesh.py` patches only the `<Mesh id=…>` it is given, and refuses if that element is missing.
- `ForcedEdge` survives in `.rev` (editor data) but is not shipped in `.riv`. After an editor re-triangulation, re-check the forced edges.
- The `--rev` / `create --from-rev` route still works offline, but it skips the drift guard. Use it only for spikes.

## 5. Rive account (verified 2026-12-11)

- Signed in as Jeffrey's account. Workspace **Learnlyai** (id 703493), with admin access.
- `rive . --publish` produced a `.riv` with **no watermark notice**. The CLI prints `watermarked: …` when the plan adds one. This is consistent with **Cadet or higher**. The CLI does not print the plan name, so confirm it on the billing page.
- The spike publish counted against the monthly allowance (Cadet: 500 per month). `--rev`, `--verify` and screenshots do not count.
- CLI analytics are **off** (`rive analytics off`).

## 6. Quality gate before considering outside help

We continue in-house if the first art pass (head plus one arm) meets all of these:

- Likeness approved by Jeffrey.
- Mesh audit passes.
- No visible tearing at ±1.2× the animation's pose range.
- The ±20° head turn reads as a turn rather than a stretch.

If the face fails twice, bring in a rigger for the face only. Everything else can stay in-house.
