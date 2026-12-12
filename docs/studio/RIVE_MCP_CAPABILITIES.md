# Rive Desktop MCP: capabilities for the studio

Date: 2026-12-12. Server: Rive Desktop MCP (`rive` 0.9.1088, 42 tools), connected to Claude Code in this session. Earlier read-only enumeration: [a0/RIVE_DESKTOP_MCP.md](a0/RIVE_DESKTOP_MCP.md).

**Status.** All nine experiments have run (§3). They ran in an isolated file, "Untitled" (file 2792365), in the project **"Jeffrey Studio — capability lab"** (project 2097454). Jeffrey created that project for this purpose, and it is the only project in `allowedProjects`.
- Before the first write, `getCurrentFile` and `session_info` confirmed that the open file is in the lab project.
- No Learnly file and no earlier Jeffrey file was opened.
- Everything in the lab file is abstract test geometry: rectangles, bars, a dot. There is no character and nothing ships from it.

## 1. How Claude drives the editor

The MCP is a structured API into the open document, not screen control. Claude cannot click, see the editor UI or switch files. It can:

- read and change the document's object graph;
- run the state machine headlessly;
- render artboards to PNG with `capture_artboard`, which is how it inspects its own work visually.

Computer use (desktop screen control) is not available in this VS Code session. The local Rive CLI (`~/.rive/bin/rive.exe`, signed in) complements the MCP. It turns RML into `.riv` and `.rev` files and renders frames headlessly; see E4 and E9.

## 2. Requirement by requirement

| Requirement | Verdict | Tools | Limits confirmed |
|---|---|---|---|
| Manipulate the editor directly | **Yes, structurally** (E1, E8). Create, rename, resize and arrange artboards; groups, shapes, layouts; set any property by key; reparent, reorder, duplicate, delete. | `open_file_editor`, `group_editor`, `path_editor`, `set_property_values`, `reorder_objects`, `duplicate_objects`, `rename_objects` | Acts only on the open file. It cannot open, create or switch files. `group_editor` ignores x/y on creation, so position is set by property key afterwards. |
| Import sophisticated artwork | **Yes, with rules** (E2). WebP imports exactly. SVG becomes an editable shape hierarchy. | `upload_asset`, `assets_tool` | SVG CSS `<style>` classes are dropped: fills fall back to black. `<text>` becomes Rive text that needs a font. **Source SVG must use inline fills and outlined text.** Uploaded assets default to `includeInExport: false` (referenced or hosted), which suits the referenced-asset plan. |
| Skeletal structures, bone hierarchies | **Yes** (E3). | `create_bones` | Bind by object id, not by name. |
| Bind meshes, configure deformation | **Yes** (E3). Auto-weighting a path to a 3-bone chain gave a smooth bend. | `mesh_rigging_tool` | **No per-vertex weight painting.** Fine weights are Editor work, or RML. |
| Inverse kinematics | **Yes, but not through the MCP** (E4). The MCP cannot create any constraint. The RML route works: write the constraint in RML, verify and render it with the CLI, write a `.rev`, then `upload_rev` it as a new file in the lab project. | Rive CLI + `upload_rev` | Imported via `.rev`, so the result is a new file, not a merge into an existing one. Constraint tuning in an open file is Editor work. |
| Timelines and keyframes | **Yes** (E5). Cubic and elastic keys; the state machine plays them. | `animation_editor` | Curve polish is still Editor work. |
| State machines and data binding | **Yes** (E6, E9). Conditions on view-model properties; binds to transform, scale and opacity. Verified at runtime in a browser. | `animation_editor`, `viewmodel_editor` | `simulateStateMachine` did **not** take a boolean's return transition (true → false), but the web runtime did. Use the simulator for a first check and the runtime harness for the verdict. The design view shows authored values, not bound ones. A scale bind gets an automatic ×0.01 converter, so zoom is a percentage. |
| Occlusion and depth | **Yes, with a pattern** (E7). Static order via `reorder_objects`. Dynamic order uses a bound-opacity "front copy" of the occluder. | `reorder_objects`, `duplicate_objects`, binds | The MCP cannot create draw-order rules. Rules also cannot cross a component boundary ([Rive docs](https://rive.app/docs/editor/fundamentals/components.md)). |
| Multiple artboards, environmental assets | **Yes** (E1, E8). A nested artboard component renders inside the environment's camera group. | `component_editor`, `list_artboards` | See the export defect below. |
| Verification | **Yes.** `capture_artboard`, `validate_structure`, `.riv` and `.rev` export. `.rev` export worked on this plan. | `capture_artboard`, `export_file` | **Defect found:** the editor's `.riv` export left out the `Env` artboard (the one with the view model, binds and nested component) while including `Rig` and `Prop`. Toggling `includeInExport` made no difference, and `validate_structure` reports the file as valid. The same document exported as `.rev` and built with the CLI includes `Env` and works. |

## 3. Experiment results (2026-12-12)

| # | Confirms | Result | Evidence |
|---|---|---|---|
| E1 | Direct manipulation, multiple artboards | **Pass.** `Env` 1920×1080, `Prop` 400×400 (component), `Rig` 800×600. | `list_artboards`, captures |
| E2 | Importing artwork | **Pass, with rules.** The WebP (512×256) placed as an Image. `public/favicon.svg` imported as an editable Node tree (2 rectangles + text), but lost its class-based fills and system font. | capture of `Prop`, hierarchy |
| E3 | Bones, mesh, deformation | **Pass.** 18-vertex bar path, 3-bone chain, auto-weighted. A 30°/35° bend deformed smoothly. | `querySkin`, captures at rest and bent |
| E4 | IK (RML route) | **Pass.** Two-bone chain with `IKConstraint parentBoneCount=1` and a keyed target. CLI frames at 1 and 60 show the chain reaching the target. `.rev` uploaded as new lab file 2792370. | CLI screenshots, `upload_rev` result |
| E5 | Timelines | **Pass.** Rotation keys with cubic and elastic interpolation. The state machine enters the `Bend` state. | `simulateStateMachine` |
| E6 | State machine, data binding | **Pass.** View model `Scene` with cameraX, cameraY, zoom, occluderFront, lampOn, walk, area (enum) and depth (enum). The camera group's x/y/scale and the occluder's opacity are bound. `Glow off ⇄ Glow on` follows `lampOn`. | simulator (driven run vs undriven run), runtime harness |
| E7 | Occlusion | **Pass (pattern).** The marker renders behind and in front of the same occluder, by static order and by the bound front copy. | captures, runtime shots 03/04 |
| E8 | Environment composition | **Pass.** Depth bands, a feathered contact shadow, a feathered glow, and `Prop` nested as a component inside the camera group. | captures |
| E9 | Runtime round trip | **Pass via the CLI build; editor `.riv` export defective (§2).** In headless Chrome with `@rive-app/webgl2` 2.59.0 and the wasm served locally, `autoBind` exposed the view model, and JS writes changed the render. | below |

E9 detail: the scene was loaded once, and each property was written from JS. All screenshots are local only (scratchpad).

| Write | Effect |
|---|---|
| zoom 160 | scales the whole view |
| cameraX 1300 | pans it |
| occluderFront 100 → 0 | the marker goes behind, then in front (1,497 px change, localized) |
| lampOn true | glow on |
| lampOn false | glow off |

No external requests were made.

Findings that change how we author:

- **Camera sign.** Binding cameraX to the group's x moves the world *with* the value. A camera that pans right needs the inverse: a converter or an authored "world offset" property. Fixed shots avoid the question.
- **Runtime names.** In this build, state and animation names reached the runtime as empty strings (`onStateChange` reported `""`). The app must not depend on state names. It reads view-model values and events, which is what the rig contract already does.
- **Export path.** Until the editor's export defect is understood, the release path is: editor → `.rev` → `rive create --from-rev` → CLI build → `yarn studio:rig` → runtime harness. That route is scriptable and was the one that worked.

## 4. Recommended asset production workflow

1. **Art direction (Jeffrey and ChatGPT).** Style frames, environment composition, character design. Nothing below starts on an area until its frames are approved.
2. **Painted and drawn parts (artist).** Separated layers for each depth band (back wall, furniture, foreground occluders) and each character part, following ASSET_PIPELINE.md naming.
   - Raster as WebP at 1x/2x display size.
   - Vector as SVG with **inline fills and outlined text** (E2).
3. **Assembly (Claude, through the MCP).**
   - import the parts;
   - build artboards, depth groups, components, bones and meshes, with auto-weights as a starting point;
   - build view models, state machines and listeners;
   - check every step with `capture_artboard`, then review the captures at desktop and phone framings before anything is shown.
4. **Constraints.** IK and Follow Path go in through RML and the CLI as a `.rev` (E4), or in the Editor.
5. **Polish (Jeffrey, or a contracted animator, in the Editor).** Per-vertex weights, acting, curve polish. The MCP covers structure; craft stays human.
6. **Build and verify.** Export `.rev`, then build with the CLI, run `yarn studio:rig`, then run the headless runtime harness that drives the view model and captures frames (E9). `APPROVED_RIG_URL` changes only after Jeffrey approves the captures.
7. **Single writer.** One side edits a file at a time (ASSET_PIPELINE.md §4). The Learnly files and earlier Jeffrey files listed in `art/studio/rive-sync.config.json` are never opened for editing.

## 5. Open items

- **Editor `.riv` export omits `Env`.** It is reproducible in lab file 2792365. Next step: bisect `Env` (remove the nested component, then the binds) in a copy, then report it to Rive with the file id. Not blocking, because the CLI route works.
- **Simulator boolean return transition.** The simulator does not take it; the runtime does. Not blocking.
- **Web runtime version.** The app pins `@rive-app/webgl2` 2.59.0. Recheck once the editor export is fixed.
- **Lab files.** 2792365 (MCP experiments) and 2792370 (IK) stay in the lab project as reference and never ship.
