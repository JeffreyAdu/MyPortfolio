/**
 * The character rig contract: the ONLY thing application code knows about the
 * character. Any .riv that exposes this view model works unchanged, whether it
 * is the M1 geometric placeholder or the production illustration. Bones,
 * meshes, drawings, clip names and layer structure are the artist's business.
 *
 * Checked against an art project by scripts/studio/check-rig-contract.ts.
 * Changing this file is an architecture change: update CHARACTER_RIG.md §3.
 */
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

export type RigProperty = keyof typeof RIG_CONTRACT.properties;
export const GESTURE_TRIGGERS = (Object.keys(RIG_CONTRACT.properties) as RigProperty[]).filter(
  (k) => RIG_CONTRACT.properties[k].type === "trigger" && k !== "gestureFinished",
);
