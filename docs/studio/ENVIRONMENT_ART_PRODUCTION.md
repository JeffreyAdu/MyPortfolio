# Environment art production: from approved artwork to an interactive Rive scene

Status: working guide, 2026-12-12.

**Direction.** A semi-realistic 2.5D environment, seen through authored camera shots with smooth transitions. The **workstation** is the first production scene.

**Roles.** Jeffrey and ChatGPT establish and approve the original artwork. Claude translates approved artwork into a working interactive scene and keeps the rendering faithful to it. This guide does not assume an external illustrator.

Companion documents:
- [ASSET_PIPELINE.md](ASSET_PIPELINE.md): character parts, meshes, weights.
- [ENVIRONMENT_RENDERING.md](ENVIRONMENT_RENDERING.md): why Rive alone, camera, depth bands.
- [CREATIVE_DIRECTION.md](CREATIVE_DIRECTION.md): look, palette, character.
- [RIVE_MCP_CAPABILITIES.md](RIVE_MCP_CAPABILITIES.md): what the tools can and cannot do.

---

## 1. What the translation must preserve

Claude does not author the look. Every property the approved artwork establishes must survive decomposition, rigging, animation and responsive framing.

- **Composition.** Camera shots come from the approved compositions. A new framing, such as portrait or close-up, is approved as its own composition. The lines that lead the eye are the routes the character walks and the order in which hotspots are found (Solarski, *The Aesthetics of Game Art and Game Design*). Ambient motion is rationed, because a moving scene gets noisy fast.
- **Perspective.** Each scene has one horizon line and one set of vanishing points. Parallax between depth bands stays small enough that planes do not visibly slide. That limit is set per scene and recorded.
- **Hierarchy and readability.** Interactive objects read as interactive *within the fiction*: through light, accent colour or value contrast, as the artwork defines it. Generic UI rings are not used (Riot Games: solve for gameplay without breaking the fantasy). The character separates from the background at every spot.
- **Shape language.** Painted silhouettes are kept exactly. Simplifying a shape for technical convenience counts as a regression.
- **Colour and light.**
  - Each lighting state (lamp on or off, screen on or off) is approved artwork, never a tint Claude invents.
  - sRGB end to end.
  - Rive adds no dynamic lighting. Only overlay strength changes at runtime: additive glow, multiply shadow, feathered light shapes (Rive Renderer).
- **Materials and storytelling.** Carried by the artwork: painted highlights, wear, real project artefacts. A prop is separated only if it is interacted with, animated, highlighted or walked behind.

## 2. Asset formats (hybrid raster and vector)

| Asset kind | Format | Rive object |
|---|---|---|
| Backdrop: walls, floor, window, distant furniture, baked light | Transparent or opaque **PNG/WebP** | `Image` |
| Furniture and props the character passes behind | Transparent **PNG/WebP**, clean alpha | `Image` in its depth band |
| Props that bend or sway: cables, leaves, chair seat | PNG/WebP + mesh and bones | `Image` + `Mesh` |
| Interactive objects with states: monitors, lamp, notebook | One asset per state, same size and registration | Component artboard with its own view model |
| Screen UI, whiteboard diagrams, labels | **SVG** or bound images and real text | Shapes, Text, image binding |
| Light and atmosphere: glow, light pools, contact shadows, tint | PNG/WebP overlay, or feathered vector | `Image` with a blend mode, or `Shape` with feather |
| Interaction cue: hover rim, focus light | Its own PNG/WebP or SVG, matching the silhouette | Opacity bound to the view model |

**SVG rules for Rive** (verified, RIVE_MCP_CAPABILITIES.md E2):
- inline fills, not CSS classes;
- text converted to outlines;
- no filters, skew, gradient transforms or embedded images.

## 3. Production modes

All three modes end in the same thing: a set of individual files plus a placement manifest (§4). **PSD is optional in every mode.**

### Mode A: modular from the outset (preferred)

Each asset is illustrated on its own as a transparent PNG, WebP or SVG against a shared **scene kit**, so the pieces fit together without repainting a finished picture. The kit fixes:

| Kit element | Purpose |
|---|---|
| Coordinate system: scene canvas size, origin top-left, pixel density | Every asset lands where it was drawn |
| Horizon line and vanishing points | All assets share one perspective |
| Floor grid and a scale reference (the character's height at each depth) | Consistent scale and grounding |
| Light direction and colour key per lighting state | Consistent shading across independently made assets |
| Depth bands and the character's walk area | Which assets must be complete because the character passes behind them |
| Shot frames (landscape, portrait) and safe areas | Composition holds in every shot |

**Rules for modular assets.**
- Paint each asset complete: no surface left out because "something covers it".
- Leave a few pixels of overlap where assets meet.
- Deliver contact shadows and glows as separate overlay assets, so objects can move or change state.
- Give state variants identical canvas size and registration.

**How it fits together.** The approved scene composition is first made as a rough or a full concept. Its assets are then produced individually against the kit and assembled. The composite is reviewed against the concept and approved as a whole.

**Trade-off.** Mode A removes the repaint step. In return it needs the kit fixed *before* asset production, and an early assembled preview to catch mismatched light or perspective between independently made assets.

### Mode B: layered artwork

A layered file (PSD or any layered export) with each object on its own layer, painted complete. Claude exports the layers to individual files and the manifest. This is useful when the artwork is painted as one picture from the start.

### Mode C: flat concept image

A finished, flattened painting has no pixels behind its objects. It can still be used:
- as the approved composition and colour reference;
- as the backdrop for parts nobody separates.

Every object that must move, change state or occlude the character has to be re-created as a complete asset (Mode A against the concept), plus a backdrop with those objects removed and the gaps painted. Mode C is the most expensive route if many objects are interactive.

## 4. Placement manifest

There is one manifest per scene: JSON committed beside the exported assets. It is the contract between the artwork and the build.

```json
{
  "scene": "workstation",
  "canvas": { "width": 3840, "height": 2160, "density": 2 },
  "horizonY": 1180,
  "light": { "key": "window, upper left", "states": ["day", "evening"] },
  "assets": [
    { "id": "back_wall_floor", "file": "back_wall_floor.webp", "band": "back", "x": 0, "y": 0 },
    { "id": "mid_desk", "file": "mid_desk.webp", "band": "mid", "x": 1210, "y": 1320, "occludes": true },
    { "id": "mid_monitor_l", "band": "mid", "x": 1460, "y": 860,
      "states": { "off": "mid_monitor_l__off.webp", "on": "mid_monitor_l__on.webp" }, "component": true },
    { "id": "fx_glow_monitor_l", "file": "fx_glow_monitor_l.webp", "band": "fx", "x": 1300, "y": 760, "blend": "add", "boundTo": "monitorOn" },
    { "id": "anchor_chair_sit", "band": "anchor", "x": 1720, "y": 1500 }
  ]
}
```

- **Naming:** `<band>_<object>[_<side>][__<state>]`, lowercase ASCII.
- Positions are in scene-canvas pixels. The build converts them to artboard units.

From the manifest, Claude:
- builds the Rive scene (depth groups, components, states, bound overlays, anchors, camera);
- assembles a **reference composite** of the same files for the regression tests (§6).

## 5. Assembly (Claude)

1. **Validate the delivery** against the manifest:
   - files present;
   - sizes and state registrations match;
   - alpha present where required;
   - sRGB, 8-bit.
2. **Build the `Env` scene from the manifest:** depth bands in the camera group, props placed, interactive objects as components with their state machines, overlays with blend mode and bound strength, anchors as nodes for the character's IK targets.
3. **Set occlusion per walk spot**, using the pattern verified in E7.
4. **Author camera shots and transitions** from the approved framings: a bound camera group with eased moves, and cross-fades under reduced motion.
5. **Add ambient animation** only where the artwork calls for it.
6. **Ship images as referenced assets**, loaded by an `assetLoader` in the app's Rive adapter that picks a density by device. The adapter does not have this yet; it is integration work.
7. **Add DOM hotspots** positioned from the anchors, for accessibility.

Build path: editor `.rev` → Rive CLI build, until the editor's `.riv` export defect is resolved (RIVE_MCP_CAPABILITIES.md §5).

## 6. Verification

**Rendering regression tests (automated).** These check that the *build* is faithful to the delivered assets: placement, blend modes, draw order, state wiring, encoding. **They do not measure artistic quality.**
- **Rest-state parity.** The Rive render of each shot and state is compared with the reference composite of the same files. A mismatch beyond resampling at edges is a build bug.
- **Change detection.** Renders from the last approved build become baselines. Any later change in pixels has to be explained.
- **Coverage.** Captures at every camera-move extreme, every occlusion spot and every interactive state.

**Artistic review (human).** Jeffrey and ChatGPT judge composition, readability, light, materials and mood. Claude supplies:
- side-by-sides of the approved artwork and the Rive render for each shot;
- greyscale and downscaled renders, to help judge value structure;
- a short capture of the interactions.

Only their approval moves an `APPROVED_*` URL.

**Performance (automated).** Frame-time percentiles on desktop and the Android baseline, `.riv` size, and asset bytes per density.

## 7. Resolution and memory: provisional

These are starting assumptions until realistic production artwork for the workstation is tested.

| Item | Starting point |
|---|---|
| Scene canvas density | 2× the 1920×1080 artboard (3840×2160) |
| Close-up density | Assets in close shots may need more: on-screen size × device pixel ratio × shot zoom |
| Decoded texture memory | Images are held uncompressed on the GPU, about 33 MB for a 3840×2160 image. Budgets are set after measuring the first real scene on desktop and the Android baseline. |
| Low-end devices | Serve 1× assets through the asset loader if measurements call for it |

## 8. Workstation: what is needed to start

From Jeffrey and ChatGPT:
- the approved workstation composition (rough or final);
- the production mode (§3; A is recommended);
- the scene-kit values: canvas, horizon, light direction and the lighting states.

The asset list is drafted from the approved composition and the interactions in CREATIVE_DIRECTION.md, then confirmed before production. Those interactions are:
- monitors showing the current project;
- the lamp;
- the notebook;
- the chair, where Jeffrey sits.
