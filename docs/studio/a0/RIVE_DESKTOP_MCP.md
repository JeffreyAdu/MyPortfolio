# Rive Desktop MCP and desktop control: investigation (2026-12-12)

ARCHITECTURE.md asks for an investigation only. Nothing here changes any Rive file. A2 does the editing.

## What was checked, and how

| Question | Evidence | Result |
|---|---|---|
| What the official docs say | Read rive.app/docs/editor/ai/mcp and rive.app/docs/llms.txt | MCP is offered **only in the desktop editor** (Windows and macOS), not the web editor. It is a local HTTP server at `http://127.0.0.1:9791/mcp`. The docs give setup steps for Claude Code (`claude mcp add --transport http rive http://127.0.0.1:9791/mcp`) and Cursor. The docs name no required plan. The docs do not list the tools. |
| Is the server running on this machine? | The desktop editor 1.9.1088 was open. `POST initialize` → `serverInfo {name: "rive", version: "0.9.1088"}`, protocol `2025-11-25`. | Yes |
| Which tools it exposes | `tools/list`, read-only. The full list is below. | **42 tools** |
| Which file is open | `session_info`, the only tool called (read-only) | `openTabs: []`. No file is open, so nothing could have been changed. |
| Is the endpoint authenticated? | Headers and a CORS preflight from `Origin: https://evil.example` | **No auth.** `access-control-allow-origin: *`, and `Mcp-Session-Id` is an allowed header. See the security note. |

The MCP server is **not** registered in Claude Code's configuration. Registering it is a persistent configuration change, so it waits for Jeffrey's go-ahead. That go-ahead is part of A2.

## Capability against the Phase-0 authoring list

| Authoring step | Tool(s) | Status |
|---|---|---|
| SVG/PNG import | `upload_asset`, `assets_tool` | Exposed |
| Mesh creation, automatic weighting, bone binding | `mesh_rigging_tool` ("generate a deformable mesh, bind bones, and auto-compute vertex weights") | Exposed |
| Bone placement | `create_bones` | Exposed |
| IK / constraints | No dedicated tool. May be reachable through `set_property_values` or `.rev` upload. | Unverified |
| Timelines and keyframes, state machines, listeners | `animation_editor`, `create_listeners` | Exposed |
| View models (the rig contract) | `viewmodel_editor` | Exposed |
| Visual self-critique | `capture_artboard` (renders a PNG for the model) | Exposed |
| Structural validation | `validate_structure` | Exposed |
| Export `.riv` | `export_file` (annotated `openWorldHint: true`) | Exposed |
| Round-trip with git | `upload_rev` (into the open file, or as a new file) | Exposed. Its interaction with `rive-sync` guards needs testing in A2. |

In A2, every one of these must be **exercised on the dedicated Jeffrey Studio file** before any capability is claimed. A tool appearing in `tools/list` is not proof that it works.

## Security note (needs Jeffrey's decision)

The editor's MCP endpoint does three things together:
- it accepts unauthenticated JSON-RPC on loopback;
- it answers CORS preflights from any origin with `*`;
- it exposes `delete_objects`, `upload_rev` and `export_file`.

As a result, a web page open in a browser on this machine could try to drive the editor while it is running. Whether a page can actually reach it depends on the browser's local-network protections. That was not tested, on purpose.

Mitigations, until Rive restricts origins:
- keep the desktop editor closed when it is not in use;
- keep Learnly files closed while MCP work runs;
- rely on `rive-sync` drift guards and the editor's revision history.

Reporting this to Rive is Jeffrey's call.

## Claude desktop control (computer use)

This session runs in the VS Code extension. It has **no computer-use tools**: no screenshot, mouse or keyboard control of the Windows desktop. Desktop control is a capability of the Claude desktop app, and it must be turned on there for the conversation. Until a session shows it working, no document claims desktop control.

The routes that are available:
- the desktop editor through MCP (above), once Jeffrey approves registering it;
- the web editor through Claude in Chrome, once Jeffrey signs in;
- the `rive` CLI, already in use.

## Tool list (from `tools/list`, Rive 1.9.1088)

The Kind column comes from each tool's MCP annotations. "writes (no hints)" means the tool published no annotations.

| Tool | Kind | First sentence of its description |
|---|---|---|
| `animation_editor` | writes (no hints) | Creates and modifies animations (state machines, linear animations, keyframes) on the active artboard. |
| `create_listeners` | writes (no hints) | Creates state machine listeners for interactivity (hover, click, drag). |
| `assets_tool` | writes (no hints) | Read and instantiate assets (images, audio, fonts, scripts, libraries, components, blobs, svg, lottie). |
| `upload_asset` | writes | Adds ONE image (png/jpeg/webp), SVG, font (ttf/otf), or audio (mp3/wav/flac) asset to the currently open file. |
| `upload_rev` | writes | Uploads a Rive document (.rev, the native coop-serialized format) to one of two destinations, chosen by the required "target" parameter: "op |
| `export_file` | writes | Exports the currently open document to disk. |
| `tag_editor` | writes (no hints) | Read and manage tags: colored labels that organize components, animations, assets, and viewmodel properties across the editor panels. |
| `component_editor` | writes (no hints) | Adds Components to other Artboards. |
| `open_file_editor` | writes (no hints) | Manage artboards in the file. |
| `session_info` | read-only | List the files open in the editor and which tab is active. |
| `layout_editor` | writes (no hints) | Creates UI layouts with flexbox-style positioning, padding, gaps, and alignment. |
| `group_editor` | writes (no hints) | Create a group (a Node). |
| `property_group_editor` | writes (no hints) | Creates Custom Property Groups and the typed Custom Properties they contain on a parent (artboard or any container component). |
| `viewmodel_editor` | writes (no hints) | Creates and manages view models and their instances. |
| `path_editor` | writes (no hints) | Creates shapes in Rive. |
| `create_bones` | writes | Create one or more bones in an artboard. |
| `mesh_rigging_tool` | writes (no hints) | Rigs images AND vector shapes for skeletal (bone) animation: generate a deformable mesh, bind bones, and auto-compute vertex weights. |
| `query_property_keys` | read-only | Get the available properties on objects by object IDs. |
| `query_objects` | read-only | Get id, type, name, and children for objects (depth-limited). |
| `query_property_values` | read-only | Get current values for object properties by object IDs and property keys. |
| `find_objects` | read-only | Search an artboard by name (case-insensitive substring) and/or type string. |
| `get_artboard_hierarchy` | read-only | Get the object tree of an artboard. |
| `list_artboards` | read-only | List all artboards (id, name, isActive). |
| `validate_structure` | read-only | List every place the file breaks its structural rules: an object under a parent it cannot have (a gradient outside a Fill or Stroke, a verte |
| `get_selection` | read-only | Returns the id, name, types, and parent id of every currently selected object in the editor. |
| `set_property_values` | writes | Set values for object properties by object IDs and property keys. |
| `delete_objects` | destructive | Permanently delete objects from the file by their IDs, with everything under them. |
| `rename_objects` | writes | Rename objects by their IDs. |
| `select_objects` | writes | Select objects in the editor by their IDs. |
| `duplicate_objects` | writes | Duplicate objects by their IDs. |
| `reorder_objects` | writes | Change draw order (z-order): sendToFront, bringForward, sendBackward, or sendToBack. |
| `reparent_objects` | writes | Move objects to a different parent in the hierarchy. |
| `capture_artboard` | read-only | Render an artboard to a PNG image so the model can examine what was actually produced, rather than inferring it from the object tree. |
| `manage_scripts` | writes (no hints) | Manages the LIFECYCLE of script and shader files: create, rename, move between folders, delete. |
| `text_editor` | writes (no hints) | View and edit EXISTING scripts in the workspace. |
| `script_diagnostics` | writes (no hints) | Get analysis/linter errors and warnings from either a specific script if "path" is provided or all diagnostics for every script in the works |
| `get_scripts` | writes (no hints) | Lists all editable code files in the workspace — both Luau scripts and WGSL shaders. |
| `run_tests` | writes (no hints) | Runs the tests for a given Tests script |
| `recompile_all_scripts` | writes (no hints) | Recompiles all scripts and updates their bytecode, committing all changes to the Luau virtual machine. |
| `grep` | writes (no hints) | Searches for a pattern across editable code files in the workspace (Luau scripts AND WGSL shaders), similar to the grep command. |
| `read_console` | writes (no hints) | Reads console output from script execution. |
| `get_scripting_reference` | writes (no hints) | Retrieve Rive scripting API definitions and code examples. |
