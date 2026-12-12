# Rive Desktop MCP: capabilities for the studio

Date: 2026-12-12. Server: Rive Desktop MCP (`rive` 0.9.1088, 42 tools), connected to Claude Code in this session. Earlier read-only enumeration: [a0/RIVE_DESKTOP_MCP.md](a0/RIVE_DESKTOP_MCP.md).

**Status.** The tool surface below is confirmed from the live server's schemas. The hands-on experiments in §3 have **not run yet**: no file is open in Rive Desktop (`session_info` returns no tabs), and no MCP tool can create or open a file. They run as soon as Jeffrey opens an empty, dedicated file (see §5). Nothing has been written to any Rive file.

## 1. How Claude drives the editor

The MCP is a structured API into the open document, not screen control. Claude cannot click, see the editor UI or switch files. It can:

- read and change the document's object graph;
- run the state machine headlessly;
- render artboards to PNG with `capture_artboard`, which is how it inspects its own work visually.

Computer use (desktop screen control) is not available in this VS Code session.

## 2. Requirement by requirement (from the tool schemas)

| Requirement | MCP support | Tools | Limits found |
|---|---|---|---|
| Manipulate the editor directly | **Yes, structurally.** Create, rename, resize and arrange artboards; create groups, shapes and layouts; set any property by key; reparent, reorder, duplicate, delete; select; undo. | `open_file_editor`, `group_editor`, `path_editor`, `layout_editor`, `set_property_values`, `query_property_keys`, `reparent_objects`, `reorder_objects`, `duplicate_objects`, `delete_objects`, `select_objects` | Acts only on the open file. Cannot open, create or switch files. Meshes and N-slicers cannot be duplicated. |
| Import sophisticated artwork | **Yes.** PNG, JPEG, WebP, SVG, fonts and audio up to 10 MB each. An SVG becomes an editable shape hierarchy; an image becomes an Image shape. A whole `.rev` (up to 100 MB) can be imported into an empty open file or created as a new file in the open file's project. | `upload_asset`, `assets_tool` (`addImageInstance`, `addSvgInstance`, `addImagesAsSolo`), `upload_rev` | One asset per call. Placing an asset is a separate step. |
| Skeletal structures, bone hierarchies | **Yes.** Root bones and chains in one call, by length and rotation or by head and tail points. | `create_bones` | Moving existing bones is done through `set_property_values`. |
| Bind meshes, configure deformation | **Yes.** Generate a traced mesh from an image (detail 0–1, subdivisions 0–4), bind bones to image meshes or vector paths, auto-weight (blend 0–1, up to 4 influences), inspect weights. | `mesh_rigging_tool` | **No per-vertex weight painting.** Fine weight correction is Editor work. |
| Inverse kinematics | **Not available through the MCP.** No tool creates constraints: IK, Follow Path, translation, distance or transform. | none | Route 1: add constraints in the Editor UI. Route 2: author them in RML (the M1 rig already used two-bone and look-at IK) and bring them in as a `.rev` through `upload_rev`. Route 2 is to be verified (E4). |
| Timelines and keyframes | **Yes.** Create timelines; add, change and delete keys with hold, linear, cubic, overshoot or elastic interpolation; reverse and distribute keys. | `animation_editor` | Keys are written per property key, so animators' curve polish is still Editor work. |
| State machines and data binding | **Yes.** State machines, layers, states, transitions, conditions on view-model properties, listeners (pointer, keyboard, view model). View models, enums, instances, binds, converters (formula, range map). Headless simulation verifies a machine actually runs. | `animation_editor` (incl. `simulateStateMachine`), `viewmodel_editor`, `create_listeners`, `property_group_editor` | Converters cannot be deleted through the MCP. |
| Multiple artboards, environmental assets | **Yes.** Create many artboards; nest an artboard as a component (Node, Leaf or Layout mode) or as a data-driven component list; manage the asset library. | `open_file_editor`, `component_editor`, `assets_tool`, `list_artboards` | A draw-order rule cannot cross a component boundary ([Rive docs](https://rive.app/docs/editor/fundamentals/components.md)). |
| Scripting (Luau, WGSL) | **Yes.** Create, edit, compile and test scripts; place node, layout and transition scripts. | `manage_scripts`, `text_editor`, `get_scripts`, `recompile_all_scripts`, `script_diagnostics`, `run_tests`, `get_scripting_reference` | Rive does not document how mature scripting is in the web runtime. Production code paths should not depend on it until a test confirms it. |
| Verification | **Yes.** Render artboards to PNG, validate structure, read the console, export `.riv` or `.rev` to disk. | `capture_artboard`, `validate_structure`, `read_console`, `export_file` | A `.rev` backup export may be refused on the current plan. `.riv` export works on all plans. |

## 3. Experiments (pending an open file)

Each experiment uses abstract test geometry: rectangles, a segmented bar, a test image. It is **not** a character, and nothing from it ships. The file is used only for these tests.

| # | Confirms | Method | Pass when |
|---|---|---|---|
| E1 | Direct manipulation, multiple artboards | Create `Env` (1920×1080) and `Prop` artboards; arrange, rename, resize; undo | `list_artboards` and a capture match |
| E2 | Importing artwork | Upload a layered SVG (an existing project asset) and a WebP image; instantiate both | Captured output matches the source, and SVG layers stay editable |
| E3 | Bones, mesh, deformation | 3-bone chain on a bar path and on a meshed image; auto-weight; key a bend | Capture at rest and bent shows a smooth deformation; `querySkin` shows weights |
| E4 | IK (RML route) | Build a small RML rig with an IK constraint using the Rive CLI, upload it as a new file with `upload_rev`, key the target | IK solves in a capture and survives the round trip |
| E5 | Timelines | Key position, rotation and opacity with cubic and elastic interpolation | `queryKeyFrames` and captures at key times |
| E6 | State machine, data binding | View model `Scene {cameraX, cameraY, zoom, area: enum}`; bind a camera group's transform; transitions on `area` | `simulateStateMachine` reaches every state; captures differ as bound |
| E7 | Occlusion | Draw-order rules ("above" or "below" a furniture shape), switched by a bound enum | A test marker renders behind, then in front of, the same object |
| E8 | Environment composition | Nest `Prop` as a component in `Env`; feathered shadow; additive light overlay | Captures show nesting, shadow and light at 1x and 2x |
| E9 | Runtime round trip | Export `.riv`; load it through the app's Rive adapter in the test harness only; drive the bound camera from JS | The page renders it, and the binding report lists the properties |

## 4. Recommended asset production workflow

1. **Art direction (Jeffrey and ChatGPT).** Style frames, environment composition, character design. Nothing below starts on an area until its frames are approved.
2. **Painted and drawn parts (artist).** Separated layers for each depth band (back wall, furniture, foreground occluders) and each character part, following ASSET_PIPELINE.md naming. Raster as WebP at 1x/2x display size; vector where shapes must stay crisp when zoomed.
3. **Assembly (Claude, through the MCP).**
   - import the parts;
   - build artboards, depth groups, components, bones and meshes, with auto-weights as a starting point;
   - build view models, state machines and listeners;
   - check every step with `capture_artboard`, then review the captures at desktop and phone framings before anything is shown.
4. **Constraints.** IK and Follow Path are added in the Editor, or in RML through `.rev` if E4 passes.
5. **Polish (Jeffrey, or a contracted animator, in the Editor).** Per-vertex weights, acting, curve polish. The MCP covers structure; craft stays human.
6. **Contract check.** `yarn studio:rig` against the exported file. `APPROVED_RIG_URL` changes only after Jeffrey approves the captures.
7. **Single writer.** One side edits a file at a time (ASSET_PIPELINE.md §4). The Learnly files and earlier Jeffrey files listed in `art/studio/rive-sync.config.json` are never opened for editing.

## 5. What Jeffrey needs to do

Open Rive Desktop and create one new, empty file named **`Jeffrey Studio — capability lab`**. Put it in a new project, not the Learnly one, and leave it as the active tab. Then add that project's id to `allowedProjects` in `art/studio/rive-sync.config.json`. Before writing anything, Claude checks the open file with `getCurrentFile`, and stops if it is not this file.
