# Scene orchestrator: Jeffrey as an embodied agent

Jeffrey AI is an **embodied conversational agent**. What he says, where he stands, what he looks at and what he touches come from one model of the world. That model is owned by deterministic code.

The LLM sees a **summary** of that world and returns **semantic intents**. The orchestrator validates each intent against the current world, turns it into concrete actions, and runs them on the audio clock.

The LLM never names a coordinate, a bone, an animation or a piece of code.

```
           ┌──────────────── world snapshot (text, ids only) ────────────────┐
           │                                                                  ▼
 visitor ─▶ UI events ─▶ ┌──────────────────────────┐   intents (JSON)   ┌──────────┐
 audio   ─▶ clock events │  Orchestrator             │ ◀───────────────── │   LLM     │
 rive    ─▶ output trig. │  world state + reducer    │                    └──────────┘
                         │  validator · planner      │
                         │  action queue (timeline)  │──▶ effects: speak, move, gesture,
                         └──────────────────────────┘     look, show artifact, camera
```

## 1. World state (single source of truth)

```ts
interface WorldState {
  scene: { active: boolean; reducedMotion: boolean; visible: boolean };
  areas: Record<AreaId, Area>;            // authored, static: workstation, monitorWall, …
  character: {
    area: AreaId; spot: SpotId;           // a named standing/sitting spot, never raw x/y
    posture: "standing" | "sitting" | "walking";
    behaviour: "idle" | "listening" | "thinking" | "speaking";
    attention: TargetId | "visitor";
    busyUntil?: number;                   // audio-clock time the current action ends
  };
  visitor: { area: AreaId; selectedTarget?: TargetId; inputMode: "text" | "voice" | "none" };
  focus: { projectId?: KnowledgeId; demoId?: DemoId; artifactOpen?: KnowledgeId };
  conversation: { turn: number; phase: "idle" | "listening" | "transcribing" | "thinking" | "speaking" | "interrupted" | "error"; lastCitations: KnowledgeId[] };
  tour: { active: boolean; stopIndex: number; stops: TourStop[]; paused: boolean };
}

interface Area { id: AreaId; spots: SpotId[]; targets: TargetId[]; neighbours: AreaId[] }
interface Target { id: TargetId; area: AreaId; kind: "monitor" | "whiteboard" | "exhibit" | "seat" | "door";
                   anchor: RiveAnchor;    // where the IK/look target goes (authored in Rive, not by the LLM)
                   shows?: KnowledgeId[] } // which content can appear on it
```

- **Authored data** lives in `src/features/studio/engine/areas.ts`: areas, spots, targets, neighbours and anchors. Positions are anchor names that the Rive file resolves. Code never invents coordinates.
- **Runtime data** (positions, attention, focus, progress) changes only through the reducer. The reducer is a pure function `(state, event) → { state, effects }`, so it can be unit-tested without a browser.

## 2. What the LLM sees

Each turn, the orchestrator sends a compact, factual snapshot. Ids come from closed lists:

```
LOCATION: you are standing at workstation.desk. Visitor is in workstation.
VISIBLE TARGETS: workstation.monitorLeft (shows: learnly-ai), workstation.monitorRight, workstation.notebook
FOCUS: project learnly-ai is open on workstation.monitorLeft.
TOUR: not active. CONVERSATION TURN: 3.
REACHABLE AREAS: monitorWall, researchCorner.
```

The snapshot goes **after** the cached prefix (persona + corpus), so it does not break prompt caching.

## 3. Intents (closed vocabulary)

| Intent | Fields | Validated against |
|---|---|---|
| `say` | `speech`, `citations[]`, optional `expression`, optional `emphasisWord` | Length, citation ids exist, groundedness rule |
| `look` | `target` | Target exists and is visible from the current area, or is `visitor` |
| `gesture` | `name`, optional `target`, optional `onWord` | Gesture allow-list. The target must be in the current area. |
| `show` | `knowledgeId`, `on` (target) | The target's `shows` list includes the id |
| `goTo` | `area` | The area exists. The planner finds a path over `neighbours`. Not allowed mid-sentence. |
| `sit` / `stand` | – | A seat spot exists in the current area |
| `tour` | `"start" \| "resume" \| "pause" \| "next"` | Tour state |

An intent that fails validation is **dropped and logged**, never repaired by guessing. A dropped `goTo` becomes a spoken offer instead ("I can walk you over to the research corner").

## 4. From intents to a timeline

1. The **planner** turns each intent into actions. For example, `goTo(researchCorner)` becomes: stand if seated, turn, walk along the path's spots, then arrive (idle).
2. Actions go into a **timeline keyed to the audio clock**:
   - Speech segments are scheduled back to back.
   - A gesture with `onWord` is placed at that word's start time minus its anticipation (about 150 ms).
   - Look changes lead their gesture by about 120 ms (eyes lead, then head, then body).
3. **Conflict rules:**
   - One upper-body gesture at a time. A later one is skipped if it would overlap.
   - Locomotion never overlaps speech. Speech waits, or Jeffrey stops walking first.
   - Under reduced motion, locomotion becomes a cross-fade cut and gestures are limited to `nod`.
4. **Completion** comes from events, never timers:
   - Audio `ended` for a segment.
   - Rive output trigger `gestureFinished` / `arrived`.
   - Cancellation.

## 5. Interruption

`interrupt` is an event like any other. The reducer:

1. Aborts the in-flight turn (fetch `AbortController` → server cancels the LLM stream and the TTS context).
2. Clears the timeline after "now".
3. Fades audio out (30 ms ramp).
4. Sets the mouth to rest, behaviour to `listening`, and attention to `visitor`.

A walk in progress finishes its current step and stops at the nearest spot, so Jeffrey never freezes mid-stride.

## 6. Activity and rendering

- The orchestrator runs a `requestAnimationFrame` sampler **only while there is something to sample**: audio playing, a scheduled action pending, or locomotion in progress. Otherwise Rive's own state machine plays the idle, and we write nothing.
- When the scene is **inactive** (tab hidden, canvas scrolled off screen, studio closed), Rive is paused (`rive.pause()` / stop advancing). The sampler is cancelled. Audio for an in-progress answer continues only if the visitor chose "keep listening". Otherwise it is interrupted.
- Writes to the Rive view model happen only when a value **changes**.

## 7. Module layout

*(Updated 2026-12-12 for the Vinext layout in [ARCHITECTURE.md](ARCHITECTURE.md) §3.)*

```
src/features/studio/
  engine/        areas.ts (authored), reducer.ts (pure), timeline.ts
  conversation/  client.ts (SSE turn client)
  audio/         player.ts (clock owner)
  animation/     visemes.ts, rig-contract.ts, rive-adapter.ts (only module importing @rive-app/*)
  components/    Studio.tsx (React shell, development state, DOM overlay)
  studio-host.ts wires engine, audio, Rive and DOM for one mounted studio
  rig.ts         APPROVED_RIG_URL: null until approved artwork exists
src/shared/contracts/protocol.ts   wire protocol, shared with the server
src/server/conversation/           segment-stream.ts, prompt.ts, stream-turn.ts
```

M1 implements: `world` (one area), `reducer` (conversation and interruption paths), `timeline` for speech, gestures and look, `lipsync`, and the adapter. Locomotion and the tour are M4.
