/**
 * Incremental extractor for a streamed reply document of the shape
 * `{ "segments": [ {…}, {…} ], "show": …, "groundedness": … }`.
 *
 * Providers stream structured output as raw text deltas and do not validate
 * partial JSON. This scanner tracks strings, escapes and depth, and hands back
 * each `segments[i]` object as soon as its closing brace arrives, so it can be
 * validated and sent to TTS before the rest of the reply exists.
 *
 * Provider-agnostic: feed it OpenAI `response.output_text.delta` or Anthropic
 * `text_delta` strings alike.
 */
export class SegmentStream {
  private buf = "";
  private pos = 0;
  private depth = 0;
  private inString = false;
  private escape = false;
  /** Depth of the segments array's interior once we are inside it, else -1. */
  private segDepth = -1;
  private objStart = -1;
  private lastKey = "";
  private keyStart = -1;
  private emitted = 0;

  /** Feed a delta. Returns raw JSON text of each segment completed by it. */
  push(delta: string): string[] {
    this.buf += delta;
    const out: string[] = [];
    for (; this.pos < this.buf.length; this.pos++) {
      const ch = this.buf[this.pos]!;
      if (this.inString) {
        if (this.escape) this.escape = false;
        else if (ch === "\\") this.escape = true;
        else if (ch === '"') {
          this.inString = false;
          if (this.keyStart >= 0) {
            this.lastKey = this.buf.slice(this.keyStart + 1, this.pos);
            this.keyStart = -1;
          }
        }
        continue;
      }
      switch (ch) {
        case '"':
          this.inString = true;
          // a string at depth 1 (top-level object) may be a key
          if (this.depth === 1) this.keyStart = this.pos;
          break;
        case "{":
          this.depth++;
          if (this.segDepth >= 0 && this.depth === this.segDepth + 1) this.objStart = this.pos;
          break;
        case "}":
          if (this.segDepth >= 0 && this.depth === this.segDepth + 1 && this.objStart >= 0) {
            out.push(this.buf.slice(this.objStart, this.pos + 1));
            this.objStart = -1;
            this.emitted++;
          }
          this.depth--;
          break;
        case "[":
          this.depth++;
          if (this.depth === 2 && this.lastKey === "segments" && this.segDepth < 0) this.segDepth = this.depth;
          break;
        case "]":
          if (this.depth === this.segDepth) this.segDepth = -2; // closed; never reopen
          this.depth--;
          break;
      }
    }
    return out;
  }

  get segmentsEmitted(): number {
    return this.emitted;
  }

  /** The whole document so far (parse it once the provider reports completion). */
  get text(): string {
    return this.buf;
  }
}
