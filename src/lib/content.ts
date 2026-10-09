import { getCollection, type CollectionEntry } from "astro:content";

export type Project = CollectionEntry<"projects">;
export type Article = CollectionEntry<"writing">;

/** Drafts render in `astro dev` so they can be previewed, never in production builds. */
const includeDrafts = import.meta.env.DEV;

export async function getProjects(): Promise<Project[]> {
  const all = await getCollection("projects", ({ data }) => includeDrafts || !data.draft);
  return all.sort((a, b) => {
    if (a.data.featured !== b.data.featured) return a.data.featured ? -1 : 1;
    if (a.data.order !== b.data.order) return a.data.order - b.data.order;
    return projectSortDate(b) - projectSortDate(a);
  });
}

export async function getFeaturedProjects(): Promise<Project[]> {
  return (await getProjects()).filter((p) => p.data.featured);
}

function projectSortDate(p: Project): number {
  if (!p.data.startDate) return 0;
  return (p.data.endDate ?? new Date()).valueOf();
}

export async function getArticles(): Promise<Article[]> {
  const all = await getCollection("writing", ({ data }) => includeDrafts || !data.draft);
  return all.sort((a, b) => b.data.pubDate.valueOf() - a.data.pubDate.valueOf());
}

/** Drafts flagged `announce: true` — listed as titles only, never linked, in production. */
export async function getAnnouncedDrafts(): Promise<Article[]> {
  if (includeDrafts) return [];
  return getCollection("writing", ({ data }) => data.draft && data.announce);
}

const WORDS_PER_MINUTE = 230;

export function readingTime(body: string | undefined): number {
  if (!body) return 1;
  const text = body
    .replace(/```[\s\S]*?```/g, " ") // code blocks read at a different pace; don't count them
    .replace(/^import .*$/gm, " ")
    .replace(/<[^>]+>/g, " ");
  const words = text.split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(words / WORDS_PER_MINUTE));
}

const dateFmt = new Intl.DateTimeFormat("en-CA", {
  year: "numeric",
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});
const monthFmt = new Intl.DateTimeFormat("en-CA", {
  year: "numeric",
  month: "short",
  timeZone: "UTC",
});

export const formatDate = (d: Date) => dateFmt.format(d);

/** Returns undefined when dates haven't been verified, so nothing is asserted. */
export function projectPeriod(p: Project): string | undefined {
  return p.data.startDate ? formatPeriod(p.data.startDate, p.data.endDate) : undefined;
}

export function formatPeriod(start: Date, end?: Date): string {
  const from = monthFmt.format(start);
  if (!end) return `${from} — Present`;
  const to = monthFmt.format(end);
  return from === to ? from : `${from} — ${to}`;
}

export const STATUS_LABEL: Record<NonNullable<Project["data"]["status"]>, string> = {
  live: "Live",
  "in-development": "In development",
  "private-beta": "Private beta",
  archived: "Archived",
  internal: "Internal",
};

/** Ensures internal hrefs match the site's trailing-slash policy. */
export const projectHref = (p: Project) => `/work/${p.id}/`;
export const articleHref = (a: Article) => `/writing/${a.id}/`;
