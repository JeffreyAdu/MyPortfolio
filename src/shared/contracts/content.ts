/**
 * Content front matter: the runtime schema and its types, in one place.
 * Used by the app's content loader (src/content/index.ts), the corpus builder
 * and scripts/check-content.ts, so build, CI and the studio agree on one contract.
 * Framework-neutral replacement for the Astro content collections (same fields,
 * defaults and rules). No dependencies.
 */

export class ContentError extends Error {}

type Obj = Record<string, unknown>;

const LINK_KINDS = ["live", "source", "demo", "video", "docs", "other"] as const;
const PROJECT_KINDS = ["product", "client", "employment", "experiment"] as const;
const PROJECT_STATUSES = ["live", "in-development", "private-beta", "archived", "internal"] as const;
const SYNDICATION = ["medium", "devto", "linkedin", "hashnode", "other"] as const;
const STUDIO_KINDS = ["fact", "faq", "persona", "boundary"] as const;

export interface ProjectLink { label: string; href: string; kind: (typeof LINK_KINDS)[number] }
export interface ProjectOutcome { value?: string | undefined; label: string }

export interface ProjectData {
  title: string;
  /** One-line positioning used on cards, meta descriptions and OG. */
  description: string;
  /** The problem in a sentence: leads the case study. */
  problem?: string | undefined;
  /** Omit until verified: unverified facts must never render. */
  role?: string | undefined;
  organization?: string | undefined;
  /** Omit until verified. No startDate → no period is shown. */
  startDate?: Date | undefined;
  /** Omit for ongoing work. */
  endDate?: Date | undefined;
  kind: (typeof PROJECT_KINDS)[number];
  /** Omit until verified. */
  status?: (typeof PROJECT_STATUSES)[number] | undefined;
  technologies: string[];
  featured: boolean;
  /** Lower numbers sort first among featured work. */
  order: number;
  /** Path relative to the content file, resolved by the loader. */
  cover?: string | undefined;
  coverAlt?: string | undefined;
  video?: { src: string; caption?: string | undefined } | undefined;
  links: ProjectLink[];
  outcomes: ProjectOutcome[];
  /** Article ids. */
  relatedWriting: string[];
  draft: boolean;
}

export interface ArticleData {
  title: string;
  description: string;
  pubDate: Date;
  updatedDate?: Date | undefined;
  tags: string[];
  /** Set only if an article originated elsewhere; otherwise the page's own URL is canonical. */
  canonicalUrl?: string | undefined;
  draft: boolean;
  /** Show a non-linked "in progress" teaser for a draft in production listings. */
  announce: boolean;
  cover?: string | undefined;
  coverAlt?: string | undefined;
  /** Overrides the cover as the social card image. */
  ogImage?: string | undefined;
  /** Project ids. */
  relatedProjects: string[];
  toc: boolean;
  /** Where this piece has been syndicated. Rendered as "Also on". */
  syndication: { platform: (typeof SYNDICATION)[number]; url: string }[];
}

/** Knowledge for Jeffrey AI. Never rendered as pages. Entries without approvedBy are drafts. */
export interface StudioKnowledgeData {
  title: string;
  kind: (typeof STUDIO_KINDS)[number];
  approvedBy?: string | undefined;
  approvedOn?: Date | undefined;
  related: string[];
}

// ── primitives ──────────────────────────────────────────────────────────────

class Reader {
  private readonly where: string;
  private readonly o: Obj;
  constructor(where: string, o: Obj) {
    this.where = where;
    this.o = o;
  }
  private fail(field: string, msg: string): never {
    throw new ContentError(`${this.where}: ${field} ${msg}`);
  }
  str(f: string): string {
    const v = this.o[f];
    if (typeof v !== "string" || !v.trim()) this.fail(f, "must be a non-empty string");
    return v;
  }
  optStr(f: string): string | undefined {
    const v = this.o[f];
    if (v === undefined || v === null) return undefined;
    if (typeof v !== "string") this.fail(f, "must be a string");
    return v;
  }
  url(f: string): string { return checkUrl(this.str(f), () => this.fail(f, "must be an absolute URL")); }
  optUrl(f: string): string | undefined {
    const v = this.optStr(f);
    return v === undefined ? undefined : checkUrl(v, () => this.fail(f, "must be an absolute URL"));
  }
  bool(f: string, d: boolean): boolean {
    const v = this.o[f];
    if (v === undefined) return d;
    if (typeof v !== "boolean") this.fail(f, "must be true or false");
    return v;
  }
  num(f: string, d: number): number {
    const v = this.o[f];
    if (v === undefined) return d;
    if (typeof v !== "number" || !Number.isFinite(v)) this.fail(f, "must be a number");
    return v;
  }
  date(f: string): Date {
    const v = this.optDate(f);
    if (!v) this.fail(f, "is required");
    return v;
  }
  optDate(f: string): Date | undefined {
    const v = this.o[f];
    if (v === undefined || v === null) return undefined;
    const d = v instanceof Date ? v : typeof v === "string" || typeof v === "number" ? new Date(v) : null;
    if (!d || Number.isNaN(d.valueOf())) this.fail(f, "must be a date");
    return d;
  }
  oneOf<T extends string>(f: string, values: readonly T[], d?: T): T {
    const v = this.o[f] ?? d;
    if (typeof v !== "string" || !(values as readonly string[]).includes(v)) this.fail(f, `must be one of ${values.join(", ")}`);
    return v as T;
  }
  optOneOf<T extends string>(f: string, values: readonly T[]): T | undefined {
    return this.o[f] === undefined ? undefined : this.oneOf(f, values);
  }
  strings(f: string): string[] {
    const v = this.o[f];
    if (v === undefined) return [];
    if (!Array.isArray(v) || v.some((x) => typeof x !== "string")) this.fail(f, "must be a list of strings");
    return v as string[];
  }
  objects(f: string): Reader[] {
    const v = this.o[f];
    if (v === undefined) return [];
    if (!Array.isArray(v) || v.some((x) => typeof x !== "object" || x === null)) this.fail(f, "must be a list of objects");
    return (v as Obj[]).map((x, i) => new Reader(`${this.where}: ${f}[${i}]`, x));
  }
  optObject(f: string): Reader | undefined {
    const v = this.o[f];
    if (v === undefined) return undefined;
    if (typeof v !== "object" || v === null || Array.isArray(v)) this.fail(f, "must be an object");
    return new Reader(`${this.where}: ${f}`, v as Obj);
  }
  unknownKeys(allowed: string[]): void {
    const extra = Object.keys(this.o).filter((k) => !allowed.includes(k));
    if (extra.length) throw new ContentError(`${this.where}: unknown field(s) ${extra.join(", ")}`);
  }
}

function checkUrl(v: string, fail: () => never): string {
  try {
    new URL(v);
    return v;
  } catch {
    return fail();
  }
}

function asObject(where: string, data: unknown): Obj {
  if (typeof data !== "object" || data === null || Array.isArray(data)) throw new ContentError(`${where}: front matter missing`);
  return data as Obj;
}

// ── collections ─────────────────────────────────────────────────────────────

const PROJECT_FIELDS = ["title", "description", "problem", "role", "organization", "startDate", "endDate", "kind", "status", "technologies", "featured", "order", "cover", "coverAlt", "video", "links", "outcomes", "relatedWriting", "draft"];

export function parseProject(where: string, data: unknown): ProjectData {
  const r = new Reader(where, asObject(where, data));
  r.unknownKeys(PROJECT_FIELDS);
  const cover = r.optStr("cover");
  const coverAlt = r.optStr("coverAlt");
  if (cover && !coverAlt) throw new ContentError(`${where}: coverAlt is required when a cover image is provided`);
  const video = r.optObject("video");
  return {
    title: r.str("title"),
    description: r.str("description"),
    problem: r.optStr("problem"),
    role: r.optStr("role"),
    organization: r.optStr("organization"),
    startDate: r.optDate("startDate"),
    endDate: r.optDate("endDate"),
    kind: r.oneOf("kind", PROJECT_KINDS, "product"),
    status: r.optOneOf("status", PROJECT_STATUSES),
    technologies: r.strings("technologies"),
    featured: r.bool("featured", false),
    order: r.num("order", 100),
    cover,
    coverAlt,
    video: video && { src: video.str("src"), caption: video.optStr("caption") },
    links: r.objects("links").map((l) => ({ label: l.str("label"), href: l.url("href"), kind: l.oneOf("kind", LINK_KINDS, "other") })),
    outcomes: r.objects("outcomes").map((o) => ({ value: o.optStr("value"), label: o.str("label") })),
    relatedWriting: r.strings("relatedWriting"),
    draft: r.bool("draft", false),
  };
}

const ARTICLE_FIELDS = ["title", "description", "pubDate", "updatedDate", "tags", "canonicalUrl", "draft", "announce", "cover", "coverAlt", "ogImage", "relatedProjects", "toc", "syndication"];

export function parseArticle(where: string, data: unknown): ArticleData {
  const r = new Reader(where, asObject(where, data));
  r.unknownKeys(ARTICLE_FIELDS);
  const cover = r.optStr("cover");
  const coverAlt = r.optStr("coverAlt");
  if (cover && !coverAlt) throw new ContentError(`${where}: coverAlt is required when a cover image is provided`);
  return {
    title: r.str("title"),
    description: r.str("description"),
    pubDate: r.date("pubDate"),
    updatedDate: r.optDate("updatedDate"),
    tags: r.strings("tags"),
    canonicalUrl: r.optUrl("canonicalUrl"),
    draft: r.bool("draft", false),
    announce: r.bool("announce", false),
    cover,
    coverAlt,
    ogImage: r.optStr("ogImage"),
    relatedProjects: r.strings("relatedProjects"),
    toc: r.bool("toc", true),
    syndication: r.objects("syndication").map((s) => ({ platform: s.oneOf("platform", SYNDICATION), url: s.url("url") })),
  };
}

export function parseStudioKnowledge(where: string, data: unknown): StudioKnowledgeData {
  const r = new Reader(where, asObject(where, data));
  r.unknownKeys(["title", "kind", "approvedBy", "approvedOn", "related"]);
  const approvedBy = r.optStr("approvedBy");
  const approvedOn = r.optDate("approvedOn");
  return { title: r.str("title"), kind: r.oneOf("kind", STUDIO_KINDS), approvedBy, approvedOn, related: r.strings("related") };
}

/** Cross-collection references (Astro's `reference()`): every id must exist. */
export function checkReferences(projects: { id: string; data: ProjectData }[], articles: { id: string; data: ArticleData }[]): void {
  const p = new Set(projects.map((x) => x.id));
  const a = new Set(articles.map((x) => x.id));
  for (const x of projects) for (const r of x.data.relatedWriting) if (!a.has(r)) throw new ContentError(`projects/${x.id}: relatedWriting "${r}" does not exist`);
  for (const x of articles) for (const r of x.data.relatedProjects) if (!p.has(r)) throw new ContentError(`writing/${x.id}: relatedProjects "${r}" does not exist`);
}
