import { describe, expect, it } from "vitest";
import { replyJsonSchema, validateSegment, type Segment } from "@/shared/contracts/protocol.ts";
import { SegmentStream } from "@/server/conversation/segment-stream.ts";
import { CueTrack, phonemesToCues, phonemeToVisemes, V, VISEMES, DEFAULT_CUE_OPTIONS } from "@/features/studio/animation/visemes.ts";
import { Timeline, GESTURE_LEAD, estimateWordStart } from "@/features/studio/engine/timeline.ts";
import { initialState, reduce, type Event, type State } from "@/features/studio/engine/reducer.ts";

const reply = {
  segments: [
    { speech: 'Hi, I\'m an AI version of Jeffrey. {braces} in "quotes" are fine in JSON.', citations: [], expression: "warm", gesture: { name: "wave", target: null, onWord: 0 }, look: "visitor" },
    { speech: "Learnly turns course material into quizzes.", citations: ["project:learnly-ai"], expression: null, gesture: null, look: null },
  ],
  show: "project:learnly-ai",
  groundedness: "grounded",
};

describe("SegmentStream", () => {
  const doc = JSON.stringify(reply, null, 1);
  for (const size of [1, 2, 3, 7, 13, 64, doc.length]) {
    it(`emits each segment exactly once when the document arrives in ${size}-char chunks`, () => {
      const s = new SegmentStream();
      const got: string[] = [];
      for (let i = 0; i < doc.length; i += size) got.push(...s.push(doc.slice(i, i + size)));
      expect(got.map((g) => JSON.parse(g))).toEqual(reply.segments);
      expect(JSON.parse(s.text)).toEqual(reply);
    });
  }
  it("emits the first segment before the second has started", () => {
    const s = new SegmentStream();
    const cut = doc.indexOf('"Learnly');
    expect(s.push(doc.slice(0, cut))).toHaveLength(1);
  });
  it("ignores objects outside the segments array", () => {
    const s = new SegmentStream();
    expect(s.push('{"meta":{"a":{"b":1}},"segments":[{"speech":"x"}],"show":null}')).toEqual(['{"speech":"x"}']);
  });
});

describe("validateSegment", () => {
  const ctx = { knowledgeIds: new Set(["project:learnly-ai"]), targets: new Set(["workstation.monitorLeft"]), spokenChars: 0, index: 0 };
  it("accepts a valid segment and drops unknown intents without repairing them", () => {
    const r = validateSegment(
      { speech: "Hello  there", citations: ["project:learnly-ai", "project:made-up"], expression: "ecstatic", gesture: { name: "point", target: "whiteboard", onWord: 1 }, look: "workstation.monitorLeft" },
      ctx,
    );
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value).toEqual<Segment>({ speech: "Hello there", citations: ["project:learnly-ai"], expression: null, gesture: null, look: "workstation.monitorLeft" });
    expect(r.dropped).toEqual(["citation:project:made-up", "expression:ecstatic", "gesture.target:whiteboard"]);
  });
  it("rejects empty, over-long, markup or URL speech", () => {
    for (const speech of ["", "x".repeat(281), "<script>", "see https://example.com"]) {
      expect(validateSegment({ speech, citations: [] }, ctx).ok).toBe(false);
    }
  });
  it("enforces the per-reply speech budget and segment count", () => {
    expect(validateSegment({ speech: "abc", citations: [] }, { ...ctx, spokenChars: 599 }).ok).toBe(false);
    expect(validateSegment({ speech: "abc", citations: [] }, { ...ctx, index: 4 }).ok).toBe(false);
  });
  it("discards an out-of-range onWord", () => {
    const r = validateSegment({ speech: "one two", citations: [], gesture: { name: "nod", target: null, onWord: 9 } }, ctx);
    expect(r.ok && r.value.gesture).toEqual({ name: "nod", target: null, onWord: null });
  });
});

describe("replyJsonSchema", () => {
  it("is strict-mode compatible: every object lists all properties as required and forbids extras", () => {
    const walk = (n: unknown): void => {
      if (!n || typeof n !== "object") return;
      const o = n as Record<string, unknown>;
      if (o.type === "object") {
        expect(o.additionalProperties).toBe(false);
        expect(new Set(o.required as string[])).toEqual(new Set(Object.keys(o.properties as object)));
      }
      for (const k of ["minLength", "maxLength", "minimum", "maximum", "oneOf", "not"]) expect(o[k]).toBeUndefined();
      Object.values(o).forEach((v) => (Array.isArray(v) ? v.forEach(walk) : walk(v)));
    };
    walk(replyJsonSchema(["project:a"], ["t"]));
  });
});

describe("visemes", () => {
  it("maps the General American IPA inventory", () => {
    const inventory = "ɑ æ ʌ ɛ e ə ɚ ɝ i ɪ j o ɔ u ʊ w m b p f v θ ð l t d n k ɡ ŋ h ʔ ɾ s z ʃ ʒ ɹ aɪ aʊ eɪ oʊ ɔɪ tʃ dʒ".split(" ");
    for (const p of inventory) expect(phonemeToVisemes(p), p).not.toBeNull();
    expect(phonemeToVisemes("ˈoʊ")).toEqual(["OW", "UW"]);
    expect(phonemeToVisemes("#")).toBeNull();
  });
  it("anticipates, holds bilabials and returns to rest after long gaps", () => {
    const cues = phonemesToCues({ phonemes: ["h", "ə", "l", "oʊ", "m", "a"], start: [0.1, 0.16, 0.22, 0.3, 0.8, 0.86], end: [0.16, 0.22, 0.3, 0.5, 0.86, 1.0] });
    expect(cues[0]!.t).toBeCloseTo(0.06); // 40 ms early
    const mbp = cues.find((c) => c.viseme === V.MBP)!;
    expect(mbp.t).toBeCloseTo(0.74); // bilabial leads by 60 ms
    expect(cues.some((c) => c.viseme === V.rest && c.t > 0.45 && c.t < 0.8)).toBe(true); // 300 ms gap → rest
    for (let i = 1; i < cues.length; i++) expect(cues[i]!.t).toBeGreaterThan(cues[i - 1]!.t);
  });
  it("merges sounds shorter than the minimum into a neighbour", () => {
    const cues = phonemesToCues({ phonemes: ["a", "t", "a"], start: [0, 0.2, 0.22], end: [0.2, 0.22, 0.4] });
    expect(cues.filter((c) => c.viseme === V.CDGK)).toHaveLength(0);
  });
  it("collapses to three shapes under reduced motion", () => {
    const cues = phonemesToCues({ phonemes: ["s", "i", "m", "o"], start: [0, 0.1, 0.2, 0.3], end: [0.1, 0.2, 0.3, 0.4] }, { ...DEFAULT_CUE_OPTIONS, reducedMotion: true });
    expect(new Set(cues.map((c) => VISEMES[c.viseme]))).toEqual(new Set(["AA", "MBP", "rest"]));
  });
  it("CueTrack samples forward in O(1) and handles rewinds", () => {
    const t = new CueTrack([{ t: 0.1, viseme: 1 }, { t: 0.2, viseme: 6 }]);
    expect([t.sample(0), t.sample(0.15), t.sample(0.25), t.sample(0.05)]).toEqual([0, 1, 6, 0]);
  });
});

describe("Timeline", () => {
  it("leads gestures before the stressed word and looks before gestures, one gesture at a time", () => {
    const tl = new Timeline();
    const seg: Segment = { speech: "look at this screen", citations: [], expression: "focused", gesture: { name: "point", target: "workstation.monitorLeft", onWord: 3 }, look: null };
    tl.planSegment(0, seg, 10, [0, 0.2, 0.35, 0.5]);
    tl.planSegment(1, { ...seg, gesture: { name: "nod", target: null, onWord: 0 } }, 10.2, [0]);
    expect(tl.due(10)).toEqual([{ kind: "expression", name: "focused" }]);
    expect(tl.due(10.25)).toEqual([{ kind: "expression", name: "focused" }, { kind: "look", anchor: "monitor" }]);
    expect(tl.due(10.36)).toEqual([{ kind: "gesture", name: "point", target: "monitor" }]);
    expect(tl.pending).toBe(0); // overlapping nod was skipped
  });

  const late: Segment = { speech: "and here is the dashboard I built", citations: [], expression: null, gesture: { name: "point", target: "workstation.monitorLeft", onWord: 4 }, look: null };

  it("places a word-tied gesture at a text estimate when timings have not arrived", () => {
    const tl = new Timeline();
    tl.planSegment(0, late, 10, []);
    const est = 10 + estimateWordStart(late.speech, 4) - GESTURE_LEAD; // "dashboard" at 16 chars / 15 cps
    expect(tl.due(est - 0.01).map((a) => a.kind)).toEqual(["look"]);
    expect(tl.due(est)).toEqual([{ kind: "gesture", name: "point", target: "monitor" }]);
  });

  it("moves the gesture to the real word when timings arrive after the first audio", () => {
    const tl = new Timeline();
    tl.planSegment(0, late, 10, []);
    tl.due(10.1);
    expect(tl.refineWords(0, [0, 0.2, 0.35, 0.5, 1.6])).toBe("refined");
    expect(tl.due(11.3)).toEqual([]); // neither the estimate (~10.92) nor its look (~10.80) fire
    expect(tl.due(11.4).map((a) => a.kind)).toEqual(["look"]); // eyes lead the moved gesture by 0.12 s
    expect(tl.due(11.45).map((a) => a.kind)).toEqual(["gesture"]); // 10 + 1.6 - 0.15
  });

  it("drops a refined gesture whose real moment is already well past, and never repeats a fired one", () => {
    const a = new Timeline();
    a.planSegment(0, late, 10, []);
    a.due(10.5); // estimate (~10.92) still pending
    expect(a.refineWords(0, [0, 0.01, 0.02, 0.03, 0.04])).toBe("dropped"); // real moment 10.0 is > 0.25 s past
    expect(a.due(12)).toEqual([]); // neither the gesture nor its look fire late
    const b = new Timeline();
    b.planSegment(0, late, 10, []);
    expect(b.due(11).map((x) => x.kind)).toEqual(["look", "gesture"]);
    expect(b.refineWords(0, [0, 0.2, 0.35, 0.5, 1.6])).toBe("none");
    expect(b.due(12)).toEqual([]);
  });
});

describe("orchestrator reducer", () => {
  const run = (events: Event[]) => events.reduce<{ s: State; fx: string[] }>((acc, e) => {
    const r = reduce(acc.s, e, ["project:learnly-ai"]);
    return { s: r.state, fx: [...acc.fx, ...r.effects.map((x) => x.type)] };
  }, { s: initialState(), fx: [] });

  it("runs a text turn through thinking → speaking → idle", () => {
    const seg: Segment = { speech: "Hi", citations: [], expression: null, gesture: null, look: null };
    const { s, fx } = run([
      { type: "SUBMIT", text: "Hello" },
      { type: "TURN_STARTED", turnId: "t1" },
      { type: "SEGMENT", turnId: "t1", index: 0, segment: seg },
      { type: "SEGMENT_AUDIBLE", index: 0 },
      { type: "REPLY_DONE", turnId: "t1", show: "project:learnly-ai" },
      { type: "DRAINED" },
    ]);
    expect(s.conversation.phase).toBe("idle");
    expect(s.focus.projectId).toBe("project:learnly-ai");
    expect(fx).toEqual(["rive", "startTurn", "announce", "scheduleSegment", "rive", "showArtifact", "rive"]);
  });
  it("interrupt aborts the turn, stops audio and ignores late segments", () => {
    const seg: Segment = { speech: "late", citations: [], expression: null, gesture: null, look: null };
    const { s, fx } = run([
      { type: "SUBMIT", text: "Hello" },
      { type: "TURN_STARTED", turnId: "t1" },
      { type: "INTERRUPT" },
      { type: "SEGMENT", turnId: "t1", index: 0, segment: seg },
    ]);
    expect(s.conversation.phase).toBe("interrupted");
    expect(fx).toContain("abortTurn");
    expect(fx).toContain("stopAudio");
    expect(fx).not.toContain("scheduleSegment");
  });
  it("a new question mid-answer cancels the old one first", () => {
    const { fx } = run([{ type: "SUBMIT", text: "a" }, { type: "SUBMIT", text: "b" }]);
    expect(fx.slice(3, 5)).toEqual(["abortTurn", "stopAudio"]);
  });
  it("scene going inactive pauses rendering and interrupts a live turn", () => {
    const { s, fx } = run([{ type: "SUBMIT", text: "a" }, { type: "SCENE_ACTIVE", active: false }]);
    expect(fx).toContain("setRendering");
    expect(s.conversation.phase).toBe("interrupted");
  });
  it("rejects selecting a target that is not in the visitor's area", () => {
    const { s } = run([{ type: "SELECT_TARGET", targetId: "researchCorner.rack" }]);
    expect(s.visitor.selectedTarget).toBeNull();
  });
});
