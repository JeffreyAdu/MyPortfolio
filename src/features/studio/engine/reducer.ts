/**
 * Deterministic scene orchestrator: a pure reducer `(state, event) → {state, effects}`.
 * No timers, no I/O, no Rive, no audio: effects describe what should happen and
 * the host (lab/main.ts) performs them. See docs/studio/SCENE_ORCHESTRATOR.md.
 *
 * M1 scope: conversation phases, interruption, scene activity, segment intents.
 */
import type { Segment, WorldSnapshot } from "@/shared/contracts/protocol.ts";
import { AREAS, anchorFor, targetsIn } from "./areas.ts";

export type Phase = "idle" | "listening" | "transcribing" | "thinking" | "speaking" | "interrupted" | "error";
export type Behaviour = "idle" | "listening" | "thinking" | "speaking";

export interface State {
  scene: { active: boolean; reducedMotion: boolean };
  character: { area: string; spot: string; posture: "standing" | "sitting"; behaviour: Behaviour; attention: string; expression: string };
  visitor: { area: string; selectedTarget: string | null; inputMode: "text" | "voice" | "none" };
  focus: { projectId: string | null };
  conversation: {
    phase: Phase;
    turn: number;
    turnId: string | null;
    pendingSegments: number;
    replyComplete: boolean;
    history: { role: "visitor" | "jeffrey"; text: string }[];
  };
  tour: { active: boolean };
}

export type Event =
  | { type: "SUBMIT"; text: string }
  | { type: "MIC_DOWN" }
  | { type: "MIC_UP" }
  | { type: "TRANSCRIPT"; text: string }
  | { type: "TURN_STARTED"; turnId: string }
  | { type: "SEGMENT"; turnId: string; index: number; segment: Segment }
  | { type: "SEGMENT_AUDIBLE"; index: number }
  | { type: "SEGMENT_END"; index: number }
  | { type: "REPLY_DONE"; turnId: string; show: string | null }
  | { type: "DRAINED" }
  | { type: "INTERRUPT" }
  | { type: "ERROR"; message: string }
  | { type: "SCENE_ACTIVE"; active: boolean }
  | { type: "REDUCED_MOTION"; reduced: boolean }
  | { type: "SELECT_TARGET"; targetId: string | null };

export type Effect =
  | { type: "startTurn"; text: string; history: State["conversation"]["history"]; world: WorldSnapshot }
  | { type: "abortTurn" }
  | { type: "stopAudio" }
  | { type: "startRecording" }
  | { type: "stopRecording" }
  | { type: "rive"; props: Partial<RiveProps> }
  | { type: "scheduleSegment"; index: number; segment: Segment }
  | { type: "showArtifact"; knowledgeId: string; on: string }
  | { type: "announce"; text: string }
  | { type: "setRendering"; active: boolean };

/** Subset of the Rive view-model contract (docs/studio/CHARACTER_RIG.md §3) the reducer drives. */
export interface RiveProps {
  behaviour: Behaviour;
  attention: string;
  expression: string;
  viseme: number;
  reducedMotion: boolean;
}

export const initialState = (): State => ({
  scene: { active: true, reducedMotion: false },
  character: { area: "workstation", spot: "standing", posture: "standing", behaviour: "idle", attention: "visitor", expression: "neutral" },
  visitor: { area: "workstation", selectedTarget: null, inputMode: "none" },
  focus: { projectId: null },
  conversation: { phase: "idle", turn: 0, turnId: null, pendingSegments: 0, replyComplete: false, history: [] },
  tour: { active: false },
});

export function snapshot(s: State, knowledgeOfProjects: string[]): WorldSnapshot {
  return {
    area: s.character.area,
    spot: s.character.spot,
    posture: s.character.posture,
    visitorArea: s.visitor.area,
    visibleTargets: targetsIn(s.character.area).map((t) => ({
      id: t.id,
      shows: t.shows.flatMap((x) => (x === "*project" ? knowledgeOfProjects : [x])),
    })),
    focusProjectId: s.focus.projectId,
    turn: s.conversation.turn,
    tourActive: s.tour.active,
  };
}

type Out = { state: State; effects: Effect[] };
const busy = (p: Phase) => p === "thinking" || p === "speaking" || p === "transcribing";

export function reduce(s: State, e: Event, projects: string[] = []): Out {
  const effects: Effect[] = [];
  const set = (patch: (d: State) => void): State => {
    const d = structuredClone(s);
    patch(d);
    return d;
  };

  switch (e.type) {
    case "SUBMIT":
    case "TRANSCRIPT": {
      const text = e.text.trim();
      if (!text) {
        if (e.type === "TRANSCRIPT") {
          effects.push({ type: "announce", text: "I didn't catch that. You can type your question instead." });
          return { state: set((d) => { d.conversation.phase = "idle"; d.character.behaviour = "idle"; }), effects };
        }
        return { state: s, effects };
      }
      if (busy(s.conversation.phase)) effects.push({ type: "abortTurn" }, { type: "stopAudio" });
      const next = set((d) => {
        d.conversation.phase = "thinking";
        d.conversation.turn += 1;
        d.conversation.turnId = null;
        d.conversation.pendingSegments = 0;
        d.conversation.replyComplete = false;
        d.conversation.history = [...d.conversation.history, { role: "visitor" as const, text }].slice(-12);
        d.character.behaviour = "thinking";
        d.visitor.inputMode = e.type === "SUBMIT" ? "text" : "voice";
      });
      effects.push(
        { type: "rive", props: { behaviour: "thinking", viseme: 0 } },
        { type: "startTurn", text, history: s.conversation.history.slice(-12), world: snapshot(next, projects) },
        { type: "announce", text: "Jeffrey is thinking…" },
      );
      return { state: next, effects };
    }

    case "MIC_DOWN": {
      if (busy(s.conversation.phase)) effects.push({ type: "abortTurn" }, { type: "stopAudio" });
      effects.push({ type: "startRecording" }, { type: "rive", props: { behaviour: "listening", attention: "visitor", viseme: 0 } });
      return { state: set((d) => { d.conversation.phase = "listening"; d.character.behaviour = "listening"; d.character.attention = "visitor"; }), effects };
    }

    case "MIC_UP": {
      if (s.conversation.phase !== "listening") return { state: s, effects };
      effects.push({ type: "stopRecording" });
      return { state: set((d) => { d.conversation.phase = "transcribing"; }), effects };
    }

    case "TURN_STARTED":
      return { state: set((d) => { d.conversation.turnId = e.turnId; }), effects };

    case "SEGMENT": {
      if (e.turnId !== s.conversation.turnId || s.conversation.phase === "interrupted") return { state: s, effects };
      effects.push({ type: "scheduleSegment", index: e.index, segment: e.segment });
      return { state: set((d) => { d.conversation.pendingSegments += 1; }), effects };
    }

    case "SEGMENT_AUDIBLE": {
      if (s.conversation.phase !== "thinking" && s.conversation.phase !== "speaking") return { state: s, effects };
      if (s.conversation.phase === "thinking") effects.push({ type: "rive", props: { behaviour: "speaking" } });
      return { state: set((d) => { d.conversation.phase = "speaking"; d.character.behaviour = "speaking"; }), effects };
    }

    case "SEGMENT_END":
      return { state: set((d) => { d.conversation.pendingSegments = Math.max(0, d.conversation.pendingSegments - 1); }), effects };

    case "REPLY_DONE": {
      if (e.turnId !== s.conversation.turnId) return { state: s, effects };
      if (e.show) {
        const monitor = targetsIn(s.character.area).find((t) => t.shows.includes("*project") || t.shows.includes(e.show!));
        if (monitor) effects.push({ type: "showArtifact", knowledgeId: e.show, on: monitor.id });
      }
      return { state: set((d) => { d.conversation.replyComplete = true; if (e.show) d.focus.projectId = e.show; }), effects };
    }

    case "DRAINED": {
      if (s.conversation.phase !== "speaking" && s.conversation.phase !== "thinking") return { state: s, effects };
      if (!s.conversation.replyComplete) return { state: s, effects };
      effects.push({ type: "rive", props: { behaviour: "idle", viseme: 0, attention: "visitor" } });
      return { state: set((d) => { d.conversation.phase = "idle"; d.character.behaviour = "idle"; d.character.attention = "visitor"; }), effects };
    }

    case "INTERRUPT": {
      if (!busy(s.conversation.phase) && s.conversation.phase !== "listening") return { state: s, effects };
      effects.push(
        { type: "abortTurn" },
        { type: "stopAudio" },
        { type: "rive", props: { behaviour: "listening", viseme: 0, attention: "visitor" } },
        { type: "announce", text: "Stopped." },
      );
      return {
        state: set((d) => {
          d.conversation.phase = "interrupted";
          d.conversation.turnId = null;
          d.character.behaviour = "listening";
          d.character.attention = "visitor";
        }),
        effects,
      };
    }

    case "ERROR": {
      effects.push({ type: "stopAudio" }, { type: "rive", props: { behaviour: "idle", viseme: 0, expression: "apologetic" } }, { type: "announce", text: e.message });
      return { state: set((d) => { d.conversation.phase = "error"; d.character.behaviour = "idle"; d.conversation.turnId = null; }), effects };
    }

    case "SCENE_ACTIVE": {
      if (s.scene.active === e.active) return { state: s, effects };
      effects.push({ type: "setRendering", active: e.active });
      if (!e.active && busy(s.conversation.phase)) effects.push({ type: "abortTurn" }, { type: "stopAudio" });
      return {
        state: set((d) => {
          d.scene.active = e.active;
          if (!e.active && busy(d.conversation.phase)) { d.conversation.phase = "interrupted"; d.conversation.turnId = null; }
        }),
        effects,
      };
    }

    case "REDUCED_MOTION":
      effects.push({ type: "rive", props: { reducedMotion: e.reduced } });
      return { state: set((d) => { d.scene.reducedMotion = e.reduced; }), effects };

    case "SELECT_TARGET": {
      const valid = e.targetId === null || targetsIn(s.visitor.area).some((t) => t.id === e.targetId);
      if (!valid) return { state: s, effects };
      if (!busy(s.conversation.phase)) effects.push({ type: "rive", props: { attention: anchorFor(e.targetId) } });
      return { state: set((d) => { d.visitor.selectedTarget = e.targetId; }), effects };
    }
  }
}

/** Record Jeffrey's spoken text into history once a reply has finished. */
export function withJeffreyLine(s: State, text: string): State {
  const d = structuredClone(s);
  d.conversation.history = [...d.conversation.history, { role: "jeffrey" as const, text }].slice(-12);
  return d;
}

export { AREAS };
