# Studio environment: rendering strategy

Date: 2026-12-12. Status: **recommendation for review** by ChatGPT (architecture) and Jeffrey (direction). Nothing here is implemented. Production visual work stays suspended until the art direction, environment composition and character design are approved.

## 1. Question

Can Rive alone render a full-viewport, immersive studio covering the requirements below, or is a second renderer justified?

- camera movement and zoom;
- depth and occlusion;
- character navigation;
- interactive furniture, workstations, monitors and whiteboards;
- environmental animation and lighting;
- character interactions with objects;
- responsive rendering and asset management.

## 2. Recommendation

**Rive alone, for a controlled 2.5D studio with authored camera shots.** Do not add PixiJS, Three.js or another renderer now. The decision is re-evaluated at gate G1 against the measured prototype (§6).

The main reason is that the character must be Rive: its rig contract, visemes, IK and audio-clock sync are already built and tested. If the environment were drawn by a second renderer, the character would sit in a separate canvas layer. A walk behind a desk then becomes a cross-canvas compositing problem, because depth is fixed per canvas. That would mean two GPU contexts, two asset pipelines and two places to debug timing. Keeping one Rive scene puts the character and the furniture in the same draw order, and the engine drives both through one view model.

## 3. Requirement by requirement

Sources are Rive's official documentation, read 2026-12-12. The links point to the pages used.

| Requirement | How it is met in Rive | Gap and mitigation | Confirmed by |
|---|---|---|---|
| **Full-viewport environment** | The `<canvas>` fills the viewport. Artboard fit is `Cover` with alignment, plus a safe area authored into the art, and `resizeDrawingSurfaceToCanvas()` on resize and DPR change ([layouts](https://rive.app/docs/runtimes/web/layouts.md)). | `Fit.Layout` reflows only Layout content, not a painted scene. The art needs bleed beyond the safe area for wide and tall screens. | Prototype on 16:9, 21:9 and phone portrait |
| **Camera, zoom, viewport** | Rive has **no camera** (not documented). A `Camera` group wraps the world; its x, y and scale are **bound to view-model numbers** (`cameraX`, `cameraY`, `zoom`). The engine eases between **authored shots** (one or more per area, with portrait variants), on the same clock as speech. | Free-roam camera is out of scope; shots are art-directed. Zooming raster art needs 2x assets for the closest shot. **Lab result (E9):** the bound zoom and pan drove the render from JS in the web runtime. The scale bind arrives with a ×0.01 converter (zoom is a percentage). Binding x directly moves the world *with* the value, so the camera needs an inverting converter or a "world offset" property. | MCP E6 ✔, E9 ✔ |
| **Layers, depth, occlusion** | Depth bands are groups: back wall, furniture, character, foreground occluders. **Draw Order Rules** ("above" or "below" a target drawable) are keyed as hold keys and selected per spot by a bound enum ([draw order](https://rive.app/docs/editor/animate-mode/animating-draw-order.md)). Solos switch variants cheaply ([solos](https://rive.app/docs/editor/manipulating-shapes/solos.md)). | Draw order cannot be changed from JS at runtime (not documented), so every walk-behind case is authored per spot. A rule cannot cross a component boundary, so occluders that interact with the character must live in the same artboard as the character instance. **Lab result (E7, E9):** the MCP cannot create Draw Order Rules (they are authored in the Editor or RML). A duplicated "front copy" of the occluder, with its opacity bound to a view-model number, switched occlusion correctly at runtime. Either form is acceptable. | MCP E7 ✔ |
| **Character navigation** | The engine already owns areas, spots and neighbours (`src/features/studio/engine/areas.ts`). Walks follow **authored paths** between neighbouring spots: a Follow Path constraint whose distance is bound to a number the engine drives ([follow path](https://rive.app/docs/editor/constraints/follow-path-constraint.md)). The walk cycle plays in a state-machine layer. Scale is bound per path for depth. | No pathfinding or nav mesh is needed, because the graph is authored. Rive does not document binding Follow Path distance; if that fails, keyed walk timelines are scrubbed instead. Constraints are added in the Editor or RML, not the MCP. **Lab result (E4):** an RML IK constraint survived the `.rev` round trip into the lab project. | MCP E4 ✔, E6 ✔ |
| **Interactive furniture, monitors, whiteboards** | Each object is a **component** artboard with its own view model: monitor content, whiteboard state, lamp on or off. Monitor and whiteboard content are bound images or text, so project media can be swapped without re-exporting. | **Accessibility:** React owns the DOM (ARCHITECTURE.md §3). Hotspots are real DOM buttons positioned from the engine's known anchor coordinates mapped through the fit transform. Rive listeners give pointer feedback only. | Prototype; the a11y suite |
| **Environmental animation, lighting** | Lighting is baked into the painted art. Monitor glow, lamp pools and time-of-day tint are overlay layers using additive blending and **vector feathering**, with strength bound to the view model ([feathering](https://rive.app/docs/editor/fundamentals/vector-feathering.md), [blend modes](https://rive.app/docs/runtimes/web/canvas-vs-webgl.md)). Ambient loops (screen flicker, steam, plants) are cheap timelines. | No dynamic lighting or normal maps. Advanced blend modes are costly on the web, so additive strength is the default. | MCP E8; frame timing |
| **Character–object interaction** | Interaction anchors in the environment (chair seat, keyboard, whiteboard marker point) feed the character's IK targets, through a target group aligned to an anchor. The engine sequences approach, then interact, then return, on the audio clock (SCENE_ORCHESTRATOR.md). | A component boundary blocks draw-order rules across it, so interaction props that wrap the character sit in the scene artboard. | MCP E4, E7 |
| **Responsive rendering** | Camera shots are chosen by aspect ratio (landscape or portrait set). Capability tiers: DPR capped at 2; ambient loops and feathering reduced on low-end devices and with reduced motion. Rendering pauses when offscreen or hidden (already implemented). | Real-device frame budgets are unknown until A2 device testing. | ACCEPTANCE_CRITERIA §G, §H |
| **Asset management** | Painted layers are **referenced assets** (WebP at 1x/2x), loaded by the runtime's asset loader from immutable `/_next/static/` URLs and cached by the browser ([loading assets](https://rive.app/docs/runtimes/web/loading-assets.md)). The `.riv` holds structure, vectors and the rig. Areas not yet visited load lazily. | SVG cannot be a referenced asset. No numeric texture or file limits are documented, so limits are measured in the prototype. | Prototype; bundle checks |

## 4. What would justify a second renderer

Any one of these, shown by measurement in the prototype, reopens the decision. A new renderer still needs its own ADR and approval.

- A true perspective camera, or parallax that layer offsets cannot fake convincingly.
- GPU particle or post-processing effects central to the art direction. Rive's GPU Canvas (WGSL) is experimental ([GPU canvas](https://rive.app/docs/runtimes/web/gpu-canvas.md)) and is not a dependency we would take on now.
- Frame time over budget on the A2 device baseline with an optimised Rive scene.
- A world too large for one Rive file in memory, even with lazy per-area loading.

The most likely candidate would be PixiJS for a painted 2D backdrop with parallax, with Rive kept for the character and interactive props. It is noted for comparison only.

## 5. Open questions for Jeffrey and ChatGPT

1. Perspective and camera: are fixed authored shots per area acceptable, or is free panning part of the vision?
2. Art medium: painted raster environment with a vector or meshed character (recommended for fidelity), or fully vector?
3. Scale of the first slice: one area (workstation) as the G1 prototype, as the roadmap already sets out.

## 6. Prototype plan (after art direction is approved)

1. **One area.** The workstation, with its approved style frame. Three depth bands, one occluder, a monitor component, a lamp glow. Two camera shots, landscape and portrait.
2. **One path.** Entrance spot to desk spot. The character asset is a stand-in only as long as approved art is missing; per Jeffrey's direction, no new placeholder character is drawn. Until then, navigation is tested with an abstract marker inside the capability lab file, which is never shown on the site.
3. **Measurements.**
   - frame time on the desktop and the Android baseline;
   - `.riv` size and asset sizes;
   - memory across 20 camera moves;
   - an occlusion correctness capture for each spot.
   The prototype is built through the `.rev` → CLI route, because the editor's `.riv` export currently drops the bound environment artboard ([RIVE_MCP_CAPABILITIES.md §5](RIVE_MCP_CAPABILITIES.md#5-open-items)).
4. **Decision at G1.** Keep Rive alone, or open an ADR for a complementary renderer.
