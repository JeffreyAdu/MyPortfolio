/**
 * Content collections for the app: MDX files compiled by Vite, front matter
 * validated against src/shared/contracts/content.ts at build time (a bad file
 * fails the build). Ids are file names, as before: /work/<id>/, /writing/<id>/.
 *
 * Drafts render only in `vite dev`, never in production builds.
 */
import type { ComponentType } from "react";
import GithubSlugger from "github-slugger";
import {
  checkReferences,
  parseArticle,
  parseProject,
  type ArticleData,
  type ProjectData,
} from "@/shared/contracts/content.ts";

type MdxModule = { default: ComponentType<{ components?: Record<string, unknown> }>; frontmatter?: unknown };

export interface ImageAsset {
  src: string;
  width?: number | undefined;
  height?: number | undefined;
}

export interface Heading {
  depth: number;
  slug: string;
  text: string;
}

export interface Entry<T> {
  id: string;
  data: T;
  /** MDX source without front matter (reading time). */
  body: string;
  Content: MdxModule["default"];
  headings: Heading[];
  cover?: ImageAsset | undefined;
}

export type Project = Entry<ProjectData>;
export type Article = Entry<ArticleData>;

const includeDrafts = import.meta.env.DEV;

const projectModules = import.meta.glob<MdxModule>("./projects/*.mdx", { eager: true });
const projectSources = import.meta.glob<string>("./projects/*.mdx", { eager: true, query: "?raw", import: "default" });
const writingModules = import.meta.glob<MdxModule>("./writing/*.mdx", { eager: true });
const writingSources = import.meta.glob<string>("./writing/*.mdx", { eager: true, query: "?raw", import: "default" });
const images = import.meta.glob<unknown>("../assets/images/*", { eager: true, import: "default" });

const idOf = (path: string) => path.replace(/^.*\//, "").replace(/\.mdx$/, "");

/** Front-matter image paths are relative to the content file, as in Astro. */
function resolveImage(dir: string, where: string, rel: string | undefined): ImageAsset | undefined {
  if (!rel) return undefined;
  const key = new URL(rel, `file:///src/content/${dir}/`).pathname.replace(/^\/src\//, "../");
  const mod = images[key];
  if (mod === undefined) throw new Error(`${where}: image ${rel} not found in src/assets/images`);
  if (typeof mod === "string") return { src: mod };
  const m = mod as { src: string; width?: number; height?: number };
  return { src: m.src, width: m.width, height: m.height };
}

/** Same ids as rehype-slug (github-slugger), so TOC links match the rendered headings. */
function headingsOf(source: string): Heading[] {
  const slugger = new GithubSlugger();
  const body = source.replace(/```[\s\S]*?```/g, "");
  const out: Heading[] = [];
  for (const m of body.matchAll(/^(#{1,6})\s+(.+?)\s*#*\s*$/gm)) {
    const text = m[2]!.replace(/[*_`]/g, "").replace(/\[([^\]]+)\]\([^)]*\)/g, "$1");
    out.push({ depth: m[1]!.length, slug: slugger.slug(text), text });
  }
  return out;
}

function load<T extends { draft: boolean }>(
  dir: string,
  modules: Record<string, MdxModule>,
  sources: Record<string, string>,
  parse: (where: string, data: unknown) => T,
): Entry<T>[] {
  return Object.entries(modules).map(([path, mod]) => {
    const id = idOf(path);
    const where = `src/content/${dir}/${id}.mdx`;
    const data = parse(where, mod.frontmatter);
    const body = (sources[path] ?? "").replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/, "");
    return { id, data, body, Content: mod.default, headings: headingsOf(body), cover: resolveImage(dir, where, (data as { cover?: string }).cover) };
  });
}

const allProjects = load("projects", projectModules, projectSources, parseProject);
const allArticles = load("writing", writingModules, writingSources, parseArticle);
checkReferences(allProjects, allArticles);

function projectSortDate(p: Project): number {
  if (!p.data.startDate) return 0;
  return (p.data.endDate ?? new Date()).valueOf();
}

export function getProjects(): Project[] {
  return allProjects
    .filter((p) => includeDrafts || !p.data.draft)
    .sort((a, b) => {
      if (a.data.featured !== b.data.featured) return a.data.featured ? -1 : 1;
      if (a.data.order !== b.data.order) return a.data.order - b.data.order;
      return projectSortDate(b) - projectSortDate(a);
    });
}

export const getFeaturedProjects = (): Project[] => getProjects().filter((p) => p.data.featured);
export const getProject = (id: string): Project | undefined => getProjects().find((p) => p.id === id);

export function getArticles(): Article[] {
  return allArticles
    .filter((a) => includeDrafts || !a.data.draft)
    .sort((a, b) => b.data.pubDate.valueOf() - a.data.pubDate.valueOf());
}

export const getArticle = (id: string): Article | undefined => getArticles().find((a) => a.id === id);

/** Drafts flagged `announce: true`: listed as titles only, never linked, in production. */
export function getAnnouncedDrafts(): Article[] {
  if (includeDrafts) return [];
  return allArticles.filter((a) => a.data.draft && a.data.announce);
}
