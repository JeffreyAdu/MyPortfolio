/**
 * Provider-independent LLM streaming. Every provider yields raw JSON text
 * deltas of a `Reply` plus one usage record; SegmentStream + validateSegment
 * do the rest, identically for all providers (docs/studio/AI_ARCHITECTURE.md §4).
 */
import Anthropic from "@anthropic-ai/sdk";
import OpenAI from "openai";
import type { Env } from "./env.ts";
import type { CorpusEntry } from "./prompt.ts";
import type { Reply } from "../../../src/studio/ai/protocol.ts";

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

export const DEFAULT_MODELS: Record<string, string> = {
  anthropic: "claude-haiku-5-5",
  openai: "gpt-6-luna",
};

export function llmProvider(name: string, env: Env): LlmProvider {
  const model = env.LLM_MODEL || DEFAULT_MODELS[name] || "mock";
  if (name === "anthropic" && env.ANTHROPIC_API_KEY) return anthropic(env, model);
  if (name === "openai" && env.OPENAI_API_KEY) return openai(env, model);
  return mock(Number(env.MOCK_LLM_TTFT_MS) || 350);
}

function anthropic(env: Env, model: string): LlmProvider {
  const client = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY });
  return {
    name: "anthropic",
    model,
    async *stream(req) {
      const effort = (env.LLM_EFFORT || undefined) as "low" | "medium" | "high" | undefined;
      const stream = client.messages.stream(
        {
          model,
          max_tokens: 2048,
          system: [{ type: "text", text: req.system, cache_control: { type: "ephemeral" } }],
          messages: [{ role: "user", content: req.user }],
          output_config: { format: { type: "json_schema", schema: req.schema }, ...(effort ? { effort } : {}) },
        },
        { signal: req.signal },
      );
      let input = 0, cached = 0, output = 0;
      for await (const ev of stream) {
        if (ev.type === "message_start") {
          input = ev.message.usage.input_tokens + (ev.message.usage.cache_creation_input_tokens ?? 0);
          cached = ev.message.usage.cache_read_input_tokens ?? 0;
        } else if (ev.type === "content_block_delta" && ev.delta.type === "text_delta") yield { delta: ev.delta.text };
        else if (ev.type === "message_delta") {
          output = ev.usage.output_tokens;
          if (ev.delta.stop_reason === "refusal") yield { refusal: "refusal" };
        }
      }
      yield { usage: { inputTokens: input + cached, cachedInputTokens: cached, outputTokens: output } };
    },
  };
}

function openai(env: Env, model: string): LlmProvider {
  const client = new OpenAI({ apiKey: env.OPENAI_API_KEY });
  return {
    name: "openai",
    model,
    async *stream(req) {
      const effort = (env.LLM_EFFORT || undefined) as "none" | "low" | "medium" | "high" | undefined;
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
