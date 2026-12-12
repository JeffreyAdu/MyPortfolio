/** Presentation helpers for content entries. Pure functions, no framework. */
import type { ProjectData } from "@/shared/contracts/content.ts";
import type { Article, Project } from "./index.ts";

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

export const STATUS_LABEL: Record<NonNullable<ProjectData["status"]>, string> = {
  live: "Live",
  "in-development": "In development",
  "private-beta": "Private beta",
  archived: "Archived",
  internal: "Internal",
};

/** Ensures internal hrefs match the site's trailing-slash policy. */
export const projectHref = (p: Project) => `/work/${p.id}/`;
export const articleHref = (a: Article) => `/writing/${a.id}/`;
