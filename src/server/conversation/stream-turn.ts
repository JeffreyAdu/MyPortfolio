/**
 * Runs one turn as a typed SSE stream. The client disconnecting (stream cancel
 * or request abort) aborts the provider calls. Logs carry metrics, never text.
 */
import "server-only";
import { encodeSse, type ServerEvent, type TurnRequest } from "@/shared/contracts/protocol.ts";
import corpusFile from "../knowledge/corpus.json";
import { llmProvider } from "../providers/llm.ts";
import { ttsProvider } from "../providers/tts.ts";
import type { ServerConfig } from "../security/secrets.ts";
import { runTurn, type TurnRecord } from "./turn.ts";
import type { CorpusEntry } from "./prompt.ts";

const corpus = (corpusFile as { entries: CorpusEntry[] }).entries;

export function streamTurn(req: TurnRequest, cfg: ServerConfig, requestSignal: AbortSignal): Response {
  const llm = llmProvider(cfg.llm);
  const tts = ttsProvider(cfg.tts);
  const ac = new AbortController();
  const record: TurnRecord = {
    turnId: crypto.randomUUID(), provider: llm.name, model: llm.model, tts: tts.name, startedAt: Date.now(),
    endedAt: null, aborted: false, abortedAt: null, activityAfterAbortMs: null, ttsChars: 0, segments: 0, rejected: 0,
  };
  const enc = new TextEncoder();
  let controller!: ReadableStreamDefaultController<Uint8Array>;
  const send = (ev: ServerEvent) => {
    if (ac.signal.aborted) return;
    try { controller.enqueue(enc.encode(encodeSse(ev))); } catch { /* closed */ }
  };
  const abort = () => {
    if (ac.signal.aborted) return;
    record.aborted = true;
    record.abortedAt = Date.now();
    record.activityAfterAbortMs = 0;
    ac.abort(new Error("client disconnected"));
  };
  requestSignal.addEventListener("abort", abort, { once: true });
  const body = new ReadableStream<Uint8Array>({
    start(c) {
      controller = c;
      runTurn({ req, llm, tts, corpus, signal: ac.signal, send, record })
        .catch(() => { if (!ac.signal.aborted) send({ type: "error", turnId: record.turnId, code: "turn_failed", message: "turn failed" }); })
        .finally(() => {
          record.endedAt = Date.now();
          try { c.close(); } catch { /* cancelled */ }
          // Content-free operational log: ids, counts and timings only.
          console.log(JSON.stringify({ evt: "turn_end", turnId: record.turnId, aborted: record.aborted, ms: record.endedAt - record.startedAt,
            afterAbortMs: record.abortedAt ? record.endedAt - record.abortedAt : null, segments: record.segments, rejected: record.rejected, ttsChars: record.ttsChars }));
        });
    },
    cancel: abort,
  });
  return new Response(body, { headers: { "Content-Type": "text/event-stream", "Cache-Control": "no-store", "X-Accel-Buffering": "no", "X-Turn-Id": record.turnId } });
}
