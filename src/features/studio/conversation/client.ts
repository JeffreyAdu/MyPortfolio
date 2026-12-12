/** Browser side of POST /turn: fetch + SSE parsing. Abort = close the stream, which aborts the server turn. */
import type { ServerEvent, TurnRequest } from "@/shared/contracts/protocol.ts";

export interface TurnHandle {
  abort(): void;
  done: Promise<void>;
}

export function startTurn(base: string, req: TurnRequest, onEvent: (ev: ServerEvent) => void): TurnHandle {
  const ac = new AbortController();
  const done = (async () => {
    const res = await fetch(`${base}/turn/`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(req),
      signal: ac.signal,
    });
    if (!res.ok || !res.body) {
      const msg = await res.text().catch(() => "");
      throw new Error(`turn ${res.status} ${msg.slice(0, 200)}`);
    }
    const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
    let buf = "";
    for (;;) {
      const { value, done } = await reader.read();
      if (done) return;
      buf += value;
      let i: number;
      while ((i = buf.indexOf("\n\n")) >= 0) {
        const block = buf.slice(0, i);
        buf = buf.slice(i + 2);
        const line = block.split("\n").find((l) => l.startsWith("data: "));
        if (line) onEvent(JSON.parse(line.slice(6)) as ServerEvent);
      }
    }
  })().catch((err) => {
    if (ac.signal.aborted) return;
    throw err;
  });
  return { abort: () => ac.abort(), done };
}

export async function transcribe(base: string, audio: Blob): Promise<string> {
  const res = await fetch(`${base}/transcribe/`, { method: "POST", headers: { "Content-Type": audio.type || "audio/webm" }, body: audio });
  if (!res.ok) throw new Error(`stt ${res.status}`);
  return ((await res.json()) as { text: string }).text;
}
