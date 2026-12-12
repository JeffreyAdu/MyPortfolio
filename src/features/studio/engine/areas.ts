/**
 * Authored world data. Positions are anchor names resolved by the Rive file,
 * never coordinates chosen by code or by the LLM.
 * M1 has one area; the rest arrive in M4 (docs/studio/SCENE_ORCHESTRATOR.md).
 */

export interface Target {
  id: string;
  kind: "monitor" | "whiteboard" | "exhibit" | "seat" | "notebook";
  /** Rive `attention` / `gestureTarget` enum value for this target. */
  anchor: string;
  /** Knowledge ids this target can display; "*project" means any project. */
  shows: string[];
}

export interface Area {
  id: string;
  spots: string[];
  targets: Target[];
  neighbours: string[];
}

export const AREAS: Record<string, Area> = {
  workstation: {
    id: "workstation",
    spots: ["desk", "standing"],
    targets: [
      { id: "workstation.monitorLeft", kind: "monitor", anchor: "monitor", shows: ["*project"] },
      { id: "workstation.monitorRight", kind: "monitor", anchor: "monitor", shows: [] },
      { id: "workstation.notebook", kind: "notebook", anchor: "exhibit", shows: [] },
    ],
    neighbours: [],
  },
};

export function targetsIn(areaId: string): Target[] {
  return AREAS[areaId]?.targets ?? [];
}

export function anchorFor(targetId: string | null | undefined): string {
  if (!targetId || targetId === "visitor") return "visitor";
  for (const a of Object.values(AREAS)) {
    const t = a.targets.find((x) => x.id === targetId);
    if (t) return t.anchor;
  }
  return "visitor";
}
