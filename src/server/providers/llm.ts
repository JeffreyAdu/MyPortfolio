/**
 * LLM streaming: OpenAI (Responses API, strict JSON schema) or the deterministic
 * mock (ARCHITECTURE.md ADR-003). Every provider yields raw JSON text
 * deltas of a `Reply` plus one usage record; SegmentStream + validateSegment
 * do the rest.
 *
 * Formerly provider-independent across Anthropic and OpenAI. Every provider yields raw JSON text
 * deltas of a `Reply` plus one usage record; SegmentStream + validateSegment
 * do the rest, identically for all providers (docs/studio/AI_ARCHITECTURE.md §4).
 */
import "server-only";
import OpenAI from "openai";
import type { CorpusEntry } from "../conversation/prompt.ts";
import type { Reply } from "@/shared/contracts/protocol.ts";

export type LlmChunk = { delta: string } | { usage: { inputTokens: number; cachedInputTokens: number; outputTokens: number } } | { refusal: string };

export interface LlmRequest {
  system: string;
  user: string;
  schema: Record<string, unknown>;
  signal: AbortSignal;
  /** For the mock only: lets it answer from real knowledge. */
  corpus: CorpusEntry[];
  question: string;
  turn: number;
  targets: string[];
}

export interface LlmProvider {
  name: string;
  model: string;
  stream(req: LlmRequest): AsyncIterable<LlmChunk>;
}

export const DEFAULT_OPENAI_MODEL = "gpt-6-luna";

export interface LlmConfig {
  /** "openai" or "mock". Anything else, or a missing key, uses the mock. */
  provider: string;
  model?: string | undefined;
  effort?: string | undefined;
  openaiKey?: string | undefined;
  mockTtftMs: number;
}

export function llmProvider(cfg: LlmConfig): LlmProvider {
  if (cfg.provider === "openai" && cfg.openaiKey) return openai(cfg.openaiKey, cfg.model || DEFAULT_OPENAI_MODEL, cfg.effort);
  return mock(cfg.mockTtftMs);
}

function openai(apiKey: string, model: string, effortSetting: string | undefined): LlmProvider {
  const client = new OpenAI({ apiKey });
  return {
    name: "openai",
    model,
    async *stream(req) {
      const effort = (effortSetting || undefined) as "none" | "low" | "medium" | "high" | undefined;
      const stream = await client.responses.create(
        {
          model,
          instructions: req.system,
          input: req.user,
          stream: true,
          store: false,
          max_output_tokens: 2048,
          text: { format: { type: "json_schema", name: "reply", strict: true, schema: req.schema } },
          ...(effort ? { reasoning: { effort } } : {}),
        },
        { signal: req.signal },
      );
      for await (const ev of stream) {
        if (ev.type === "response.output_text.delta") yield { delta: ev.delta };
        else if (ev.type === "response.refusal.delta") yield { refusal: ev.delta };
        else if (ev.type === "response.completed" && ev.response.usage) {
          const u = ev.response.usage;
          yield { usage: { inputTokens: u.input_tokens, cachedInputTokens: u.input_tokens_details?.cached_tokens ?? 0, outputTokens: u.output_tokens } };
        }
      }
    },
  };
}

const sleep = (ms: number, signal: AbortSignal) =>
  new Promise<void>((res, rej) => {
    const t = setTimeout(res, ms);
    signal.addEventListener("abort", () => (clearTimeout(t), rej(signal.reason)), { once: true });
  });

/**
 * Deterministic stand-in. Answers from the real corpus (first sentences of the
 * matched project's fields) so the scene, captions and TTS path see realistic
 * text. It streams JSON in small deltas at a realistic token rate.
 */
function mock(ttftMs: number): LlmProvider {
  return {
    name: "mock",
    model: "mock",
    async *stream(req) {
      const reply = mockReply(req);
      const json = JSON.stringify(reply);
      await sleep(ttftMs, req.signal);
      for (let i = 0; i < json.length; i += 12) {
        yield { delta: json.slice(i, i + 12) };
        await sleep(12, req.signal); // ≈ 250 tokens/s
      }
      yield { usage: { inputTokens: Math.round((req.system.length + req.user.length) / 4), cachedInputTokens: 0, outputTokens: Math.round(json.length / 4) } };
    },
  };
}

const firstSentence = (s: string) => (/^[^.!?]*[.!?]/.exec(s)?.[0] ?? s).trim();

export function mockReply(req: Pick<LlmRequest, "corpus" | "question" | "turn" | "targets">): Reply {
  const q = req.question.toLowerCase();
  const monitor = req.targets.find((t) => t.includes("monitor")) ?? null;
  const project = req.corpus.find((e) => {
    if (e.kind !== "project") return false;
    const slug = e.id.split(":")[1]!;
    return q.includes(e.title.toLowerCase()) || q.includes(slug.replace(/-/g, " ")) || q.includes(slug.split("-")[0]!);
  });
  if (project) {
    const field = (name: string) => new RegExp(`^${name}: (.*)$`, "m").exec(project.text)?.[1] ?? "";
    return {
      segments: [
        {
          speech: `${project.title} is one of mine. ${firstSentence(field("Summary"))}`,
          citations: [project.id],
          expression: "warm",
          gesture: monitor ? { name: "point", target: monitor, onWord: 0 } : null,
          look: monitor,
        },
        { speech: firstSentence(field("Problem")) || "It started from a real problem I wanted to solve.", citations: [project.id], expression: "focused", gesture: null, look: "visitor" },
        { speech: "I've put it up on the monitor if you want a closer look.", citations: [], expression: null, gesture: { name: "nod", target: null, onWord: null }, look: null },
      ],
      show: project.id,
      groundedness: "grounded",
    };
  }
  return {
    segments: [
      {
        speech: req.turn <= 1 ? "Hi, I'm Jeffrey's AI. Welcome to the studio." : "That's not something I have approved notes on.",
        citations: [],
        expression: "warm",
        gesture: req.turn <= 1 ? { name: "wave", target: null, onWord: 0 } : null,
        look: "visitor",
      },
      { speech: "Ask me about Learnly, ClauseGuard, or any of the other projects here, and I'll walk you through it.", citations: [], expression: null, gesture: { name: "openPalms", target: null, onWord: 3 }, look: null },
    ],
    show: null,
    groundedness: req.turn <= 1 ? "small_talk" : "no_approved_source",
  };
}
