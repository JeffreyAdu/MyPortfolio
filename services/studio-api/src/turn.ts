/**
 * One conversational turn: LLM stream → SegmentStream → validateSegment →
 * per-segment TTS → SSE. Segments are spoken in order; the LLM keeps streaming
 * while earlier segments synthesise. Abort stops the LLM and TTS at once.
 */
import { SegmentStream } from "../../../src/studio/ai/segment-stream.ts";
import { GROUNDEDNESS, replyJsonSchema, validateSegment, type ServerEvent, type TurnRequest } from "../../../src/studio/ai/protocol.ts";
import type { LlmProvider } from "./llm.ts";
import type { TtsProvider } from "./tts.ts";
import { systemPrompt, userMessage, type CorpusEntry } from "./prompt.ts";

export interface TurnRecord {
  turnId: string;
  provider: string;
  model: string;
  tts: string;
  startedAt: number;
  endedAt: number | null;
  aborted: boolean;
  abortedAt: number | null;
  /** ms from abort to the last provider activity: should be ~0 if cancellation works. */
  activityAfterAbortMs: number | null;
  ttsChars: number;
  segments: number;
  rejected: number;
}

export async function runTurn(opts: {
  req: TurnRequest;
  llm: LlmProvider;
  tts: TtsProvider;
  corpus: CorpusEntry[];
  signal: AbortSignal;
  send: (ev: ServerEvent) => void;
  record: TurnRecord;
}): Promise<void> {
  const { req, llm, tts, corpus, signal, send, record } = opts;
  const turnId = record.turnId;
  const t0 = Date.now();
  const knowledgeIds = corpus.map((e) => e.id);
  const targets = req.world.visibleTargets.map((t) => t.id);
  const ctx = { knowledgeIds: new Set(knowledgeIds), targets: new Set(targets), spokenChars: 0, index: 0 };
  const metric = (name: string, ms = Date.now() - t0) => send({ type: "metric", turnId, name, ms });
  const touch = () => {
    if (signal.aborted && record.abortedAt) record.activityAfterAbortMs = Date.now() - record.abortedAt;
  };

  send({ type: "turn", turnId, provider: `${llm.name}:${llm.model}`, tts: tts.name });

  let speakQueue = Promise.resolve();
  let spoken = 0;
  const speak = (index: number, text: string) => {
    speakQueue = speakQueue.then(async () => {
      if (signal.aborted) return;
      const s0 = Date.now();
      let seq = 0;
      record.ttsChars += text.length;
      try {
      await tts.synthesize(text, signal, (o) => {
        touch();
        if (signal.aborted) return;
        if (o.kind === "audio") {
          if (seq === 0) metric(`tts_ttfb_${index}`, Date.now() - s0);
          if (seq === 0 && index === 0) metric("first_audio");
          send({ type: "audio", turnId, index, seq: seq++, sampleRate: o.sampleRate, pcm: o.pcm });
        } else if (o.kind === "words") send({ type: "timing", turnId, index, words: { words: o.words, start: o.start, end: o.end } });
        else send({ type: "timing", turnId, index, phonemes: { phonemes: o.phonemes, start: o.start, end: o.end } });
      });
      } catch (err) {
        if (signal.aborted) return;
        // TTS failed mid-reply: captions carry on as text (AI_ARCHITECTURE.md failure table)
        send({ type: "error", turnId, code: "tts_failed", message: String(err).slice(0, 200) });
      }
      if (!signal.aborted) send({ type: "segment_end", turnId, index });
    });
  };

  const stream = new SegmentStream();
  let raw = "";
  let usage = { inputTokens: 0, cachedInputTokens: 0, outputTokens: 0 };
  let first = true;
  for await (const chunk of llm.stream({
    system: systemPrompt(corpus),
    user: userMessage(req),
    schema: replyJsonSchema(knowledgeIds, targets) as unknown as Record<string, unknown>,
    signal,
    corpus,
    question: req.text,
    turn: req.world.turn,
    targets,
  })) {
    touch();
    if (signal.aborted) return;
    if ("usage" in chunk) { usage = chunk.usage; continue; }
    if ("refusal" in chunk) { send({ type: "error", turnId, code: "refusal", message: "The model declined to answer." }); continue; }
    if (first) { metric("llm_ttft"); first = false; }
    raw += chunk.delta;
    for (const segText of stream.push(chunk.delta)) {
      const index = ctx.index++;
      let parsed: unknown;
      try { parsed = JSON.parse(segText); } catch { parsed = null; }
      const v = validateSegment(parsed, { ...ctx, index });
      if (!v.ok) {
        record.rejected++;
        send({ type: "rejected", turnId, index, errors: v.errors });
        continue;
      }
      ctx.spokenChars += v.value.speech.length;
      if (spoken++ === 0) metric("first_segment");
      record.segments++;
      send({ type: "segment", turnId, index, segment: v.value, dropped: v.dropped });
      speak(index, v.value.speech);
    }
  }
  metric("llm_done");

  // show + groundedness come after the segments in the object; validate them too.
  let show: string | null = null;
  let groundedness: (typeof GROUNDEDNESS)[number] = "grounded";
  try {
    const full = JSON.parse(raw) as { show?: unknown; groundedness?: unknown };
    if (typeof full.show === "string" && ctx.knowledgeIds.has(full.show)) show = full.show;
    if (typeof full.groundedness === "string" && (GROUNDEDNESS as readonly string[]).includes(full.groundedness)) groundedness = full.groundedness as typeof groundedness;
  } catch {
    send({ type: "error", turnId, code: "invalid_json", message: "Reply was not valid JSON." });
  }
  if (spoken === 0) send({ type: "error", turnId, code: "no_speech", message: "No valid segment." });
  send({ type: "reply", turnId, show, groundedness });

  await speakQueue;
  if (signal.aborted) return;
  send({ type: "usage", turnId, ...usage, ttsChars: record.ttsChars });
  metric("done");
  send({ type: "done", turnId });
}
