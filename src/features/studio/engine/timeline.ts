/**
 * Audio-clock timeline. Actions are keyed to AudioContext time and fired by a
 * sampler the host calls once per animation frame *only while work is pending*.
 * Pure data + a `due(now)` query, so it is unit-testable with a fake clock.
 *
 * Word timings may arrive before, with, or after a segment's first audio
 * (Cartesia's order is unverified; the mock sends them after). A gesture tied
 * to a word is therefore placed at an *estimate* from the text and corrected by
 * `refineWords` when the real timing lands. The estimate doubles as a deadline:
 * if timings never come, the gesture still fires. A correction that arrives
 * after the gesture fired changes nothing (never repeat), and one whose real
 * moment is already well past drops the gesture (never fire visibly late).
 */
import type { Segment } from "@/shared/contracts/protocol.ts";
import { anchorFor } from "./areas.ts";

export type Action =
  | { kind: "look"; anchor: string }
  | { kind: "gesture"; name: string; target: string }
  | { kind: "expression"; name: string };

interface Item { t: number; action: Action; segment: number; tag?: "gesture" | "gestureLook" }

export const GESTURE_LEAD = 0.15; // s before the stressed word
export const LOOK_LEAD = 0.12; // s before the gesture (eyes lead)
/** Speaking rate for estimates before word timings exist (English TTS ≈ 14–16 chars/s). */
export const EST_CHARS_PER_SECOND = 15;
/** A refined time already this far in the past is dropped rather than fired late. */
export const LATE_TOLERANCE = 0.25;

interface PendingGesture { onWord: number; start: number; duration: number }

/** Estimated start of word `i` (seconds from segment start) from its character offset. */
export function estimateWordStart(speech: string, i: number): number {
  const chars = speech.split(" ").slice(0, i).reduce((n, w) => n + w.length + 1, 0);
  return chars / EST_CHARS_PER_SECOND;
}

export class Timeline {
  private items: Item[] = [];
  private gestureBusyUntil = -Infinity;
  private pendingGestures = new Map<number, PendingGesture>();
  private lastNow = -Infinity;

  /**
   * Place a segment's intents once its audio start is known.
   * @param start  context time of the segment's first sample
   * @param words  word start times relative to segment start known so far (may be empty)
   */
  planSegment(index: number, seg: Segment, start: number, words: number[], gestureDuration = 1.2): void {
    if (seg.expression) this.add({ t: start, action: { kind: "expression", name: seg.expression }, segment: index });
    let lookAt = start;
    if (seg.gesture) {
      const onWord = seg.gesture.onWord;
      const known = onWord != null ? words[onWord] : undefined;
      const rel = onWord == null ? 0.2 : (known ?? estimateWordStart(seg.speech, onWord));
      const t = Math.max(start, start + rel - GESTURE_LEAD);
      if (t >= this.gestureBusyUntil) {
        // one upper-body gesture at a time: a later overlapping one is skipped
        const target = anchorFor(seg.gesture.target);
        this.add({ t, action: { kind: "gesture", name: seg.gesture.name, target }, segment: index, tag: "gesture" });
        this.gestureBusyUntil = t + gestureDuration;
        if (seg.gesture.target && !seg.look) {
          lookAt = Math.max(start, t - LOOK_LEAD);
          this.add({ t: lookAt, action: { kind: "look", anchor: target }, segment: index, tag: "gestureLook" });
        }
        if (onWord != null && known === undefined) this.pendingGestures.set(index, { onWord, start, duration: gestureDuration });
      }
    }
    if (seg.look) this.add({ t: lookAt, action: { kind: "look", anchor: anchorFor(seg.look) }, segment: index });
  }

  /**
   * Word timings for a segment arrived (cumulative, relative to segment start).
   * Moves an estimated gesture to its real word if it has not fired yet.
   */
  refineWords(index: number, words: number[]): "refined" | "dropped" | "none" {
    const p = this.pendingGestures.get(index);
    if (!p || words[p.onWord] === undefined) return "none";
    this.pendingGestures.delete(index);
    const g = this.items.find((i) => i.segment === index && i.tag === "gesture");
    if (!g) return "none";
    const t = Math.max(p.start, p.start + words[p.onWord]! - GESTURE_LEAD);
    if (t < this.lastNow - LATE_TOLERANCE) {
      this.items = this.items.filter((i) => !(i.segment === index && (i.tag === "gesture" || i.tag === "gestureLook")));
      this.gestureBusyUntil = -Infinity;
      return "dropped";
    }
    g.t = t;
    const look = this.items.find((i) => i.segment === index && i.tag === "gestureLook");
    if (look) look.t = Math.max(p.start, t - LOOK_LEAD);
    this.gestureBusyUntil = t + p.duration;
    this.items.sort((a, b) => a.t - b.t);
    return "refined";
  }

  private add(item: Item) {
    this.items.push(item);
    this.items.sort((a, b) => a.t - b.t);
  }

  /** Remove and return actions due at or before `now`. */
  due(now: number): Action[] {
    this.lastNow = now;
    let n = 0;
    while (n < this.items.length && this.items[n]!.t <= now) n++;
    const fired = this.items.splice(0, n);
    for (const f of fired) if (f.tag === "gesture") this.pendingGestures.delete(f.segment);
    return fired.map((i) => i.action);
  }

  clear(): void {
    this.items = [];
    this.pendingGestures.clear();
    this.gestureBusyUntil = -Infinity;
    this.lastNow = -Infinity;
  }

  get pending(): number {
    return this.items.length;
  }
}
