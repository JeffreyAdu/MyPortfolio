/**
 * IPA phoneme → viseme mapping and cue scheduling.
 * See docs/studio/CHARACTER_RIG.md §5 for the table and the scheduling rules.
 */

export const VISEMES = ["rest", "AA", "EH", "IY", "OW", "UW", "MBP", "FV", "TH", "L", "CDGK", "SZ", "CHJ"] as const;
export type VisemeName = (typeof VISEMES)[number];
export const V = Object.fromEntries(VISEMES.map((v, i) => [v, i])) as Record<VisemeName, number>;

const SINGLE: Record<string, VisemeName> = {
  ɑ: "AA", a: "AA", æ: "AA", ʌ: "AA",
  ɛ: "EH", e: "EH", ə: "EH", ɚ: "EH", ɝ: "EH",
  i: "IY", ɪ: "IY", j: "IY",
  o: "OW", ɔ: "OW",
  u: "UW", ʊ: "UW", w: "UW",
  m: "MBP", b: "MBP", p: "MBP",
  f: "FV", v: "FV",
  θ: "TH", ð: "TH",
  l: "L", ɫ: "L",
  t: "CDGK", d: "CDGK", n: "CDGK", k: "CDGK", ɡ: "CDGK", g: "CDGK", ŋ: "CDGK", h: "CDGK", ʔ: "CDGK", ɾ: "CDGK",
  s: "SZ", z: "SZ",
  ʃ: "CHJ", ʒ: "CHJ", ɹ: "CHJ", r: "CHJ",
};

/** Diphthongs and affricates: split into parts across the phoneme's duration. */
const MULTI: Record<string, VisemeName[]> = {
  aɪ: ["AA", "IY"], aʊ: ["AA", "UW"], eɪ: ["EH", "IY"], oʊ: ["OW", "UW"], ɔɪ: ["OW", "IY"],
  tʃ: ["CHJ"], dʒ: ["CHJ"], "t͡ʃ": ["CHJ"], "d͡ʒ": ["CHJ"],
};

const STRIP = /[ˈˌːˑ̩̯ʰ̃]/g;

/** Map one IPA phoneme token to one or more visemes; unknown symbols → null. */
export function phonemeToVisemes(token: string): VisemeName[] | null {
  const p = token.normalize("NFC").replace(STRIP, "").trim();
  if (!p) return null;
  if (MULTI[p]) return MULTI[p]!;
  if (SINGLE[p]) return [SINGLE[p]!];
  // Unknown multi-char token: map each char we know, in order.
  const parts = [...p].map((c) => SINGLE[c]).filter((x): x is VisemeName => !!x);
  return parts.length ? parts : null;
}

export interface Cue {
  /** Seconds, relative to the start of the segment's audio. */
  t: number;
  viseme: number;
}

export interface CueOptions {
  anticipation: number; // s
  bilabialAnticipation: number; // s
  minDuration: number; // s: shorter sounds merge into a neighbour
  restGap: number; // s: silences longer than this return to rest
  reducedMotion: boolean;
}

export const DEFAULT_CUE_OPTIONS: CueOptions = {
  anticipation: 0.04,
  bilabialAnticipation: 0.06,
  minDuration: 0.045,
  restGap: 0.15,
  reducedMotion: false,
};

const VISIBILITY: Partial<Record<VisemeName, number>> = { MBP: 5, FV: 4, OW: 3, UW: 3, AA: 3, CHJ: 2, TH: 2 };

/** Collapse to three shapes under reduced motion: rest, open, closed. */
function reduce(v: VisemeName): VisemeName {
  if (v === "rest") return "rest";
  if (v === "MBP" || v === "FV") return "MBP";
  return "AA";
}

export function phonemesToCues(
  ph: { phonemes: string[]; start: number[]; end: number[] },
  opts: CueOptions = DEFAULT_CUE_OPTIONS,
): Cue[] {
  // 1. expand to timed visemes
  type Span = { v: VisemeName; s: number; e: number };
  const spans: Span[] = [];
  for (let i = 0; i < ph.phonemes.length; i++) {
    const s = ph.start[i]!, e = ph.end[i]!;
    const vs = phonemeToVisemes(ph.phonemes[i]!);
    if (!vs || !(e >= s)) continue;
    const step = (e - s) / vs.length;
    vs.forEach((v, k) => spans.push({ v: opts.reducedMotion ? reduce(v) : v, s: s + k * step, e: s + (k + 1) * step }));
  }
  spans.sort((a, b) => a.s - b.s);

  // 2. insert rests for long gaps
  const withRests: Span[] = [];
  let prevEnd = 0;
  for (const sp of spans) {
    if (sp.s - prevEnd > opts.restGap) withRests.push({ v: "rest", s: prevEnd, e: sp.s });
    withRests.push(sp);
    prevEnd = Math.max(prevEnd, sp.e);
  }
  if (spans.length) withRests.push({ v: "rest", s: prevEnd, e: prevEnd + 0.2 });

  // 3. merge too-short spans into the more visible neighbour; never drop bilabials
  const merged: Span[] = [];
  for (const sp of withRests) {
    const last = merged[merged.length - 1];
    if (last && last.v === sp.v) {
      last.e = sp.e;
      continue;
    }
    if (last && sp.e - sp.s < opts.minDuration && sp.v !== "MBP" && sp.v !== "rest") {
      if ((VISIBILITY[sp.v] ?? 1) > (VISIBILITY[last.v] ?? 1) && last.v !== "MBP") last.v = sp.v;
      last.e = sp.e;
      continue;
    }
    merged.push({ ...sp });
  }

  // 4. cues with anticipation; bilabials lead more and always hold ≥ 1 frame
  const cues: Cue[] = [];
  for (const sp of merged) {
    const lead = sp.v === "MBP" ? opts.bilabialAnticipation : opts.anticipation;
    const t = Math.max(0, sp.s - lead);
    const prev = cues[cues.length - 1];
    if (prev && t <= prev.t) {
      // collision: keep bilabial closure visible for one frame by nudging
      if (VISEMES[prev.viseme] === "MBP") cues.push({ t: prev.t + 1 / 60, viseme: V[sp.v] });
      else prev.viseme = V[sp.v];
      continue;
    }
    cues.push({ t, viseme: V[sp.v] });
  }
  return cues;
}

/** Fallback when phoneme timestamps are missing: crude cues from word timings. */
export function wordsToCues(w: { words: string[]; start: number[]; end: number[] }): Cue[] {
  const cues: Cue[] = [];
  for (let i = 0; i < w.words.length; i++) {
    const s = w.start[i]!, e = w.end[i]!;
    const word = w.words[i]!.toLowerCase();
    cues.push({ t: Math.max(0, s - 0.04), viseme: /^[mbp]/.test(word) ? V.MBP : V.AA });
    if (e - s > 0.18) cues.push({ t: s + (e - s) / 2, viseme: /[ou]/.test(word) ? V.OW : V.EH });
    cues.push({ t: e, viseme: V.rest });
  }
  return cues.sort((a, b) => a.t - b.t);
}

/** Pointer-based sampler: O(1) amortised while time moves forward. */
export class CueTrack {
  private i = -1;
  readonly cues: Cue[];
  constructor(cues: Cue[]) {
    this.cues = cues;
  }
  /** Latest viseme whose cue time is ≤ t, or rest before the first cue. */
  sample(t: number): number {
    if (this.i >= 0 && this.cues[this.i]!.t > t) this.i = -1; // time went backwards: rescan
    while (this.i + 1 < this.cues.length && this.cues[this.i + 1]!.t <= t) this.i++;
    return this.i < 0 ? V.rest : this.cues[this.i]!.viseme;
  }
  /** Cue time of the currently active cue (for offset measurement). */
  activeCueTime(): number | null {
    return this.i < 0 ? null : this.cues[this.i]!.t;
  }
}
