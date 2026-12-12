/**
 * The character rig contract: the ONLY thing application code knows about the
 * character. Any .riv that exposes this view model works unchanged, whether it
 * is the M1 geometric placeholder or the production illustration. Bones,
 * meshes, drawings, clip names and layer structure are the artist's business.
 *
 * Checked against an art project by scripts/studio/check-rig-contract.ts.
 * Changing this file is an architecture change: update CHARACTER_RIG.md §3.
 *
 * Versioning: `RIG_CONTRACT` (v1) is required and enforced. `RIG_CONTRACT_PLANNED`
 * (v2: locomotion, facing, posture, environment interactions) is optional: the
 * checker reports what a rig provides, and code must treat each planned
 * property as absent until the rig has it (RiveAdapter skips missing ones).
 * Promoting a planned property to required is additive and never renames v1.
 */
export const RIG_CONTRACT_VERSION = 1;

export const RIG_CONTRACT = {
  artboard: "Jeffrey",
  stateMachine: "Jeffrey",
  viewModel: "Jeffrey",
  properties: {
    behaviour: { type: "enum", values: ["idle", "listening", "thinking", "speaking"] },
    attention: { type: "enum", values: ["visitor", "monitor", "whiteboard", "exhibit", "away"] },
    expression: { type: "enum", values: ["neutral", "warm", "curious", "focused", "amused", "apologetic"] },
    /** Index into VISEMES (src/studio/animation/visemes.ts), 0 = rest. */
    viseme: { type: "number" },
    lookX: { type: "number" },
    lookY: { type: "number" },
    reducedMotion: { type: "boolean" },
    wave: { type: "trigger" },
    point: { type: "trigger" },
    openPalms: { type: "trigger" },
    nod: { type: "trigger" },
    /** Output: the rig fires it when a gesture clip has finished. */
    gestureFinished: { type: "trigger" },
  },
} as const;

/**
 * v2, planned (CHARACTER_RIG.md §3.2). Position in the studio is never a rig
 * property: the host moves the character's root along authored paths; the rig
 * only receives semantics so feet, turns and seat contact look right.
 */
export const RIG_CONTRACT_PLANNED = {
  /** 0 = standing still, 100 = authored walk speed. Host moves the root at speed × `strideSpeed` so feet don't slide. */
  moveSpeed: { type: "number" },
  /** Drawn view the character presents. Rigs may author a subset and mirror; missing views fall back to the nearest. */
  facing: { type: "enum", values: ["s", "sw", "w", "nw", "n", "ne", "e", "se"] },
  posture: { type: "enum", values: ["standing", "sitting"] },
  /** Output: fired when a posture or facing transition has settled (orchestrator waits on it, never on a timer). */
  postureSettled: { type: "trigger" },
  /** Environmental interaction played at the current spot; anchors are authored in the scene, not passed in. */
  interaction: { type: "enum", values: ["none", "typeAtKeyboard", "pickUpNotebook", "writeOnWhiteboard", "presentToScreen"] },
  interact: { type: "trigger" },
  interactionFinished: { type: "trigger" },
  /** Remaining v1-doc gestures and refinements. */
  countOnFingers: { type: "trigger" },
  shrug: { type: "trigger" },
  headTilt: { type: "trigger" },
  expressionIntensity: { type: "number" },
  mouthOpen: { type: "number" },
  /** Optional output for footstep audio. */
  footstep: { type: "trigger" },
} as const;

export type RigProperty = keyof typeof RIG_CONTRACT.properties;
export type PlannedRigProperty = keyof typeof RIG_CONTRACT_PLANNED;
export const GESTURE_TRIGGERS = (Object.keys(RIG_CONTRACT.properties) as RigProperty[]).filter(
  (k) => RIG_CONTRACT.properties[k].type === "trigger" && k !== "gestureFinished",
);
