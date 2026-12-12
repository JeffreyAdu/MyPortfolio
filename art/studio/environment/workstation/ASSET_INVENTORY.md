# Workstation: asset inventory

Generated from `scene.json` by `scripts/studio/scene_spec.py`. Do not edit by hand; edit `scene.json` and re-run.

Master canvas 3840x2160 px, sRGB. Each asset is delivered at exactly the listed size, so that placed at (x, y) it lines up with the reference. `reference/crops/<id>.jpg` shows what each asset must match (cut from the reference, which is 1672x941; deliver at master size, not crop size).

| # | id | band | x, y | size (px) | format | states | what it is | notes |
|---|---|---|---|---|---|---|---|---|
| 1 | `ext_city_view` | exterior | 0, 0 | 1745x1061 | png-or-webp | evening, day | Everything seen through the left window wall: sky, clouds, Ottawa skyline with the Peace Tower and Parliament, trees and river. Opaque rectangle; the window frames are NOT part of it. | Paint the full rectangle, including the parts hidden behind mullions, the vine and the desk lamp.; opaque |
| 2 | `far_office` | far | 3158, 92 | 682x1229 | png-or-webp | evening, day | Second work area at the back right: its window, ceiling and lights, desks, chair, monitors, plants, the wall with the '</>' sign (sign glow is fx_neon_code). Seen past the shelving unit. | Paint the area hidden by the shelving unit's side and the right-edge plant.; opaque |
| 3 | `back_room_shell` | back | 0, 0 | 3840x2160 | png-or-webp | evening, day | Room architecture only: ceiling, beams, ducts and ceiling lights; window wall frames and mullions; brick column; the charcoal back wall behind the whiteboard and shelves; wall sconce; baseboards; wooden floor (empty). Window glass and the opening to the far office are TRANSPARENT. | Empty room: floor, walls and wall base painted where furniture, rug, sofa and plants stand. |
| 4 | `floor_rug` | floor | 740, 1442 | 2930x718 | png-or-webp | - | Grey-violet patterned area rug lying flat on the floor. | Full rug, including under the coffee table, sofa and table plant. |
| 5 | `mid_bookshelf` | mid | 2646, 41 | 666x1296 | png-or-webp | - | Dark wood and black-steel shelving unit (front and receding side) with books, cameras, globe and objects. Excludes the table lamp and the hanging plant (separate assets). | Paint the shelf behind the lamp and the hanging plant.; occludes character: dynamic: in front of the character on the corridor-to-shelf path |
| 6 | `mid_chair` | mid | 1047, 854 | 473x680 | png-or-webp | facing_desk, turned_out | Black mesh ergonomic chair with headrest and five-star base. | 'turned_out' (to be drawn): chair swivelled about 140 degrees to face the camera, so Jeffrey can sit and talk to the visitor.; occludes character: dynamic: in front of the character when he stands behind it |
| 7 | `mid_desk` | mid | 225, 960 | 1631x579 | png-or-webp | - | Long wooden desk with black steel frame and legs, cable tray. | Full desk top and frame, including under monitors, props and behind the chair. |
| 8 | `mid_desk_lamp` | mid | 257, 597 | 381x505 | png-or-webp | on, off | Black architect desk lamp, head lit (warm). Its light pool is fx_desk_lamp_pool. | Lamp state. |
| 9 | `mid_desk_props` | mid | 558, 930 | 1238x200 | png-or-webp | - | Desk clutter: headphones on stand, mug, macro pad, mouse, small plant, stacked books. | Each object complete; transparent between objects. |
| 10 | `mid_guitar` | mid | 2457, 850 | 207x468 | png-or-webp | - | Sunburst acoustic guitar on a floor stand. | Optional hotspot (personal story). |
| 11 | `mid_hanging_plant_shelf` | mid | 2825, 87 | 257x506 | png-or-webp | - | Trailing pothos hanging in front of the shelving unit. | animation: slow sway (mesh) |
| 12 | `mid_keyboard` | mid | 960, 1017 | 299x72 | png-or-webp | - | Keyboard (and mouse pad edge). | Character hand anchor sits on it. |
| 13 | `mid_monitor_center` | mid | 850, 730 | 404x303 | png-or-webp | off, on | Centre monitor: bezel and stand; screen area dark (content is content_monitor_center). | Primary project screen. |
| 14 | `mid_monitor_left` | mid | 535, 719 | 342x296 | png-or-webp | off, on | Left monitor: bezel and stand; screen area dark (content is content_monitor_left). | Shows project material. |
| 15 | `mid_monitor_right` | mid | 1224, 735 | 379x257 | png-or-webp | off, on | Right monitor: bezel and stand; screen area dark (content is content_monitor_right). | Shows metrics and diagrams. |
| 16 | `mid_pc_tower` | mid | 1392, 1102 | 330x269 | png-or-webp | - | PC tower with glass side and two ring fans (fan glow is fx_pc_rgb). |  |
| 17 | `mid_plant_floor` | mid | 1814, 994 | 230x285 | png-or-webp | - | Small plant in a white pot on the floor by the wall. |  |
| 18 | `mid_plant_right` | mid | 3698, 501 | 142x941 | png-or-webp | - | Tall plant in a white pot cut by the right frame edge. | Extend past the right edge by about 40 reference px for camera pans.; animation: gentle sway (mesh) |
| 19 | `mid_plant_tall` | mid | 1530, 519 | 422x519 | png-or-webp | - | Tall broad-leaf plant behind the right end of the desk. | animation: gentle sway (mesh) |
| 20 | `mid_plant_window` | mid | 0, 896 | 390x578 | png-or-webp | - | Large leafy plant in a white pot by the window, left of the desk. | animation: gentle sway (mesh) |
| 21 | `mid_shelf_lamp` | mid | 2921, 988 | 111x124 | png-or-webp | on, off | Small glowing cube lamp on the lower shelf. | Light state follows scene lighting. |
| 22 | `mid_speaker_left` | mid | 349, 868 | 188x221 | png-or-webp | - | Left studio monitor speaker. |  |
| 23 | `mid_speaker_right` | mid | 1566, 850 | 134x170 | png-or-webp | - | Right studio monitor speaker. |  |
| 24 | `mid_whiteboard` | mid | 1892, 367 | 763x602 | png-or-webp | - | Whiteboard: frame, white surface and marker tray with markers. Surface BLANK (diagram is content_whiteboard). | Hotspot: architecture walkthrough. Content bound per case study. |
| 25 | `mid_whiteboard_light` | mid | 2051, 324 | 365x76 | png-or-webp | - | Linear wall light above the whiteboard (fixture only; its light is fx_whiteboard_wash). |  |
| 26 | `content_monitor_center` | content | 870, 746 | 366x221 | png-or-webp | - | Default screen image for the center monitor (code editor / gradient wallpaper / dashboard as in the reference). Delivered flat (front-on, 16:9); the build warps it into the screen quad. | Deliver at 1920x1080 flat; box shows on-screen placement only.; opaque |
| 27 | `content_monitor_left` | content | 558, 740 | 303x257 | png-or-webp | - | Default screen image for the left monitor (code editor / gradient wallpaper / dashboard as in the reference). Delivered flat (front-on, 16:9); the build warps it into the screen quad. | Deliver at 1920x1080 flat; box shows on-screen placement only.; opaque |
| 28 | `content_monitor_right` | content | 1245, 760 | 340x195 | png-or-webp | - | Default screen image for the right monitor (code editor / gradient wallpaper / dashboard as in the reference). Delivered flat (front-on, 16:9); the build warps it into the screen quad. | Deliver at 1920x1080 flat; box shows on-screen placement only.; opaque |
| 29 | `content_whiteboard` | content | 1957, 441 | 634x450 | svg | - | Hand-drawn system diagram on the whiteboard: 'System Architecture', Client -> API -> AI Services, Data, checklist. Bound per case study; this asset is the default. | Bound to case-study data.; SVG with inline fills and outlined text (RIVE_MCP_CAPABILITIES.md E2). A hand-drawn marker look. |
| 30 | `fg_coffee_table` | fg | 1263, 1585 | 1539x575 | png-or-webp | - | Walnut coffee table with black steel frame. | Full top, including under the props and plant.; occludes character: always (when the character stands behind it) |
| 31 | `fg_hanging_vine` | fg | 0, 0 | 547x762 | png-or-webp | - | Hanging pothos vine at the top-left, nearest the camera. | Extend past the top and left edges by about 40 reference px.; animation: slow sway (mesh) |
| 32 | `fg_plant_bottom_left` | fg | 0, 1566 | 363x594 | png-or-webp | - | Large foreground leaves, bottom-left corner. | Extend past the edges by about 40 reference px.; occludes character: always |
| 33 | `fg_sofa` | fg | 0, 1373 | 1883x787 | png-or-webp | - | Brown leather sofa with cushions and knitted throw (back toward camera, foreground). | Extend past the left and bottom edges by about 40 reference px.; occludes character: always |
| 34 | `fg_table_plant` | fg | 2046, 1424 | 411x377 | png-or-webp | - | Leafy plant in a white ceramic pot on the table. | animation: slight sway; occludes character: always |
| 35 | `fg_table_props` | fg | 1700, 1603 | 422x248 | png-or-webp | - | Hardback book, mug and small notebook on the table. |  |
| 36 | `fx_ceiling_lights` | fx | 1562, 0 | 2278x551 | png-or-webp | - | Glow of the ceiling light strips. | blend: add |
| 37 | `fx_desk_lamp_pool` | fx | 218, 861 | 758x345 | png-or-webp | - | Warm light pool from the desk lamp on desk and wall. | blend: add |
| 38 | `fx_grade` | fx | 0, 0 | 3840x2160 | png-or-webp | evening, day | Full-frame colour grade for the lighting state (vignette and warmth for evening; neutral daylight for day). | blend: multiply-or-soft-light |
| 39 | `fx_monitor_glow` | fx | 494, 661 | 1171x499 | png-or-webp | - | Cool screen glow on desk surface and nearby objects. | blend: add |
| 40 | `fx_neon_code` | fx | 3537, 556 | 241x151 | png-or-webp | - | '</>' neon sign glow in the far office. | animation: subtle flicker; blend: add |
| 41 | `fx_pc_rgb` | fx | 1373, 1075 | 377x331 | png-or-webp | - | Violet ring-fan glow and floor reflection. | animation: slow pulse; blend: add |
| 42 | `fx_shelf_lamp_glow` | fx | 2839, 914 | 284x285 | png-or-webp | - | Glow around the cube lamp. | blend: add |
| 43 | `fx_shelf_led` | fx | 2637, 37 | 679x1304 | png-or-webp | - | Warm LED strip glow under each shelf. | blend: add |
| 44 | `fx_steam` | fx | 1810, 1412 | 147x283 | png-or-webp | - | Steam rising from the coffee mug. | animation: looping rise; blend: screen |
| 45 | `fx_whiteboard_wash` | fx | 1879, 317 | 790x675 | png-or-webp | - | Warm wash from the whiteboard light. | blend: add |
| 46 | `fx_window_light` | fx | 0, 0 | 3840x2160 | png-or-webp | evening, day | Window light: floor light streaks, window-edge bloom and warm wash on surfaces facing the window. | blend: add |

46 assets.
