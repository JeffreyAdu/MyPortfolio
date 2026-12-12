/**
 * Studio wire protocol, shared verbatim by the browser and the Worker route handlers.
 *
 * Keep this file dependency-free: the Worker bundles it with a relative import.
 * The LLM's reply schema is the lowest common denominator of OpenAI strict
 * json_schema and Anthropic output_config.format (see docs/studio/AI_ARCHITECTURE.md §4):
 * every property required, optional values nullable, ids as enums, no length or
 * range keywords. Lengths and ranges are enforced by `validateSegment` instead.
 */

export const EXPRESSIONS = ["neutral", "warm", "curious", "focused", "amused", "apologetic"] as const;
export const GESTURES = ["wave", "point", "openPalms", "countOnFingers", "shrug", "nod", "headTilt"] as const;
export const GROUNDEDNESS = ["grounded", "no_approved_source", "small_talk", "out_of_scope"] as const;

export type Expression = (typeof EXPRESSIONS)[number];
export type GestureName = (typeof GESTURES)[number];
export type Groundedness = (typeof GROUNDEDNESS)[number];
export type KnowledgeId = string;
export type TargetId = string;

export interface GestureIntent {
  name: GestureName;
  target: TargetId | null;
  /** Index into this segment's words (whitespace-split). Scheduler may ignore. */
  onWord: number | null;
}

export interface Segment {
  speech: string;
  citations: KnowledgeId[];
  expression: Expression | null;
  gesture: GestureIntent | null;
  look: TargetId | null;
}

export interface Reply {
  segments: Segment[];
  show: KnowledgeId | null;
  groundedness: Groundedness;
}

export const LIMITS = {
  segmentsMax: 4,
  speechChars: 280,
  replySpeechChars: 600,
  citationsMax: 4,
  inputChars: 500,
  historyTurns: 6,
} as const;

/** Builds the reply JSON schema for the ids that exist right now. */
export function replyJsonSchema(knowledgeIds: readonly string[], targets: readonly string[]) {
  const nullableEnum = (values: readonly string[]) => ({ anyOf: [{ type: "string", enum: [...values] }, { type: "null" }] });
  const segment = {
    type: "object",
    additionalProperties: false,
    required: ["speech", "citations", "expression", "gesture", "look"],
    properties: {
      speech: { type: "string", description: `Spoken words, plain text, at most ${LIMITS.speechChars} characters.` },
      citations: { type: "array", items: { type: "string", enum: [...knowledgeIds] } },
      expression: nullableEnum(EXPRESSIONS),
      gesture: {
        anyOf: [
          {
            type: "object",
            additionalProperties: false,
            required: ["name", "target", "onWord"],
            properties: {
              name: { type: "string", enum: [...GESTURES] },
              target: nullableEnum(targets),
              onWord: { anyOf: [{ type: "integer" }, { type: "null" }] },
            },
          },
          { type: "null" },
        ],
      },
      look: nullableEnum(targets),
    },
  };
  return {
    type: "object",
    additionalProperties: false,
    required: ["segments", "show", "groundedness"],
    properties: {
      segments: { type: "array", items: segment, description: `1 to ${LIMITS.segmentsMax} segments.` },
      show: nullableEnum(knowledgeIds),
      groundedness: { type: "string", enum: [...GROUNDEDNESS] },
    },
  } as const;
}

export interface ValidationContext {
  knowledgeIds: ReadonlySet<string>;
  /** Targets that exist in the character's current area (world-validated). */
  targets: ReadonlySet<string>;
  /** Characters of speech already accepted for this reply. */
  spokenChars: number;
  index: number;
}

export type Validated<T> = { ok: true; value: T; dropped: string[] } | { ok: false; errors: string[] };

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const oneOf = <T extends string>(list: readonly T[], v: unknown): v is T => typeof v === "string" && (list as readonly string[]).includes(v);

/**
 * Validates one segment. Structural faults reject the segment (it is never
 * spoken). Optional intents that fail are dropped, not repaired.
 */
export function validateSegment(raw: unknown, ctx: ValidationContext): Validated<Segment> {
  const errors: string[] = [];
  const dropped: string[] = [];
  if (!isObj(raw)) return { ok: false, errors: ["segment is not an object"] };
  if (ctx.index >= LIMITS.segmentsMax) return { ok: false, errors: ["too many segments"] };

  const speech = typeof raw.speech === "string" ? raw.speech.replace(/\s+/g, " ").trim() : "";
  if (!speech) errors.push("empty speech");
  if (speech.length > LIMITS.speechChars) errors.push("speech too long");
  if (ctx.spokenChars + speech.length > LIMITS.replySpeechChars) errors.push("reply too long");
  if (/[<>{}`]|https?:\/\//i.test(speech)) errors.push("speech contains markup or a URL");

  const citations: string[] = [];
  if (!Array.isArray(raw.citations)) errors.push("citations missing");
  else
    for (const c of raw.citations) {
      if (typeof c === "string" && ctx.knowledgeIds.has(c) && !citations.includes(c)) citations.push(c);
      else dropped.push(`citation:${String(c)}`);
    }
  if (citations.length > LIMITS.citationsMax) citations.length = LIMITS.citationsMax;
  if (errors.length) return { ok: false, errors };

  let expression: Expression | null = null;
  if (raw.expression != null) {
    if (oneOf(EXPRESSIONS, raw.expression)) expression = raw.expression;
    else dropped.push(`expression:${String(raw.expression)}`);
  }

  let look: string | null = null;
  if (raw.look != null) {
    if (typeof raw.look === "string" && (raw.look === "visitor" || ctx.targets.has(raw.look))) look = raw.look;
    else dropped.push(`look:${String(raw.look)}`);
  }

  let gesture: GestureIntent | null = null;
  if (raw.gesture != null) {
    const g = raw.gesture;
    if (isObj(g) && oneOf(GESTURES, g.name)) {
      const target =
        g.target == null ? null : typeof g.target === "string" && (g.target === "visitor" || ctx.targets.has(g.target)) ? g.target : undefined;
      const words = speech.split(" ").length;
      const onWord = Number.isInteger(g.onWord) && (g.onWord as number) >= 0 && (g.onWord as number) < words ? (g.onWord as number) : null;
      if (target === undefined) dropped.push(`gesture.target:${String(g.target)}`);
      else gesture = { name: g.name, target, onWord };
    } else dropped.push("gesture");
  }

  return { ok: true, value: { speech, citations, expression, gesture, look }, dropped };
}

/** Server → browser events, sent as SSE `event:` / `data:` pairs. */
export type ServerEvent =
  | { type: "turn"; turnId: string; provider: string; tts: string }
  | { type: "segment"; turnId: string; index: number; segment: Segment; dropped: string[] }
  | { type: "rejected"; turnId: string; index: number; errors: string[] }
  | { type: "audio"; turnId: string; index: number; seq: number; sampleRate: number; pcm: string /* base64 f32le mono */ }
  | {
      type: "timing";
      turnId: string;
      index: number;
      words?: { words: string[]; start: number[]; end: number[] };
      phonemes?: { phonemes: string[]; start: number[]; end: number[] };
    }
  | { type: "segment_end"; turnId: string; index: number }
  | { type: "reply"; turnId: string; show: KnowledgeId | null; groundedness: Groundedness }
  | { type: "metric"; turnId: string; name: string; ms: number }
  | { type: "usage"; turnId: string; inputTokens: number; cachedInputTokens: number; outputTokens: number; ttsChars: number }
  | { type: "done"; turnId: string }
  | { type: "error"; turnId: string; code: string; message: string };

export interface TurnRequest {
  text: string;
  history: { role: "visitor" | "jeffrey"; text: string }[];
  world: WorldSnapshot;
  /** Provider override for measurements in the lab (server allow-lists it). */
  provider?: string;
  tts?: string;
}

/** What the LLM is told about the world: ids only, never coordinates. */
export interface WorldSnapshot {
  area: string;
  spot: string;
  posture: "standing" | "sitting";
  visitorArea: string;
  visibleTargets: { id: string; shows: string[] }[];
  focusProjectId: string | null;
  turn: number;
  tourActive: boolean;
}

export function describeWorld(w: WorldSnapshot): string {
  const targets = w.visibleTargets.map((t) => (t.shows.length ? `${t.id} (can show: ${t.shows.join(", ")})` : t.id)).join(", ");
  return [
    `LOCATION: you are ${w.posture} at ${w.area}.${w.spot}. The visitor is in ${w.visitorArea}.`,
    `VISIBLE TARGETS: visitor, ${targets}.`,
    `FOCUS: ${w.focusProjectId ? `project ${w.focusProjectId} is open` : "nothing open"}.`,
    `CONVERSATION TURN: ${w.turn}. TOUR: ${w.tourActive ? "active" : "not active"}.`,
  ].join("\n");
}

export function encodeSse(ev: ServerEvent): string {
  return `event: ${ev.type}\ndata: ${JSON.stringify(ev)}\n\n`;
}
