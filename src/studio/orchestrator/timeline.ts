/**
 * Audio-clock timeline. Actions are keyed to AudioContext time and fired by a
 * sampler the host calls once per animation frame *only while work is pending*.
 * Pure data + a `due(now)` query, so it is unit-testable with a fake clock.
 */
import type { Segment } from "../ai/protocol.ts";
import { anchorFor } from "../world/areas.ts";

export type Action =
  | { kind: "look"; anchor: string }
  | { kind: "gesture"; name: string; target: string }
  | { kind: "expression"; name: string };

interface Item { t: number; action: Action; segment: number }

export const GESTURE_LEAD = 0.15; // s before the stressed word
export const LOOK_LEAD = 0.12; // s before the gesture (eyes lead)

export class Timeline {
  private items: Item[] = [];
  private gestureBusyUntil = -Infinity;

  /**
   * Place a segment's intents once its audio start and word timings are known.
   * @param start  context time of the segment's first sample
   * @param words  word start times relative to segment start (may be empty)
   */
  planSegment(index: number, seg: Segment, start: number, words: number[], gestureDuration = 1.2): void {
    if (seg.expression) this.add(start, { kind: "expression", name: seg.expression }, index);
    let lookAt = start;
    if (seg.gesture) {
      const w = seg.gesture.onWord != null ? words[seg.gesture.onWord] : undefined;
      const t = Math.max(start, start + (w ?? 0.2) - GESTURE_LEAD);
      if (t >= this.gestureBusyUntil) {
        // one upper-body gesture at a time: a later overlapping one is skipped
        this.add(t, { kind: "gesture", name: seg.gesture.name, target: anchorFor(seg.gesture.target) }, index);
        this.gestureBusyUntil = t + gestureDuration;
        if (seg.gesture.target && !seg.look) lookAt = Math.max(start, t - LOOK_LEAD);
        if (seg.gesture.target && !seg.look) this.add(lookAt, { kind: "look", anchor: anchorFor(seg.gesture.target) }, index);
      }
    }
    if (seg.look) this.add(lookAt, { kind: "look", anchor: anchorFor(seg.look) }, index);
  }

  private add(t: number, action: Action, segment: number) {
    this.items.push({ t, action, segment });
    this.items.sort((a, b) => a.t - b.t);
  }

  /** Remove and return actions due at or before `now`. */
  due(now: number): Action[] {
    let n = 0;
    while (n < this.items.length && this.items[n]!.t <= now) n++;
    return this.items.splice(0, n).map((i) => i.action);
  }

  clear(): void {
    this.items = [];
    this.gestureBusyUntil = -Infinity;
  }

  get pending(): number {
    return this.items.length;
  }
}
