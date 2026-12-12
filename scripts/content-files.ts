/**
 * Node-side content reader for build scripts (corpus, checks). Parses front
 * matter with `yaml` and validates it against the same schema the app uses
 * (src/shared/contracts/content.ts), so a file that fails here fails the build too.
 */
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parse } from "yaml";
import {
  checkReferences,
  parseArticle,
  parseProject,
  parseStudioKnowledge,
  type ArticleData,
  type ProjectData,
  type StudioKnowledgeData,
} from "../src/shared/contracts/content.ts";

export const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const contentDir = join(root, "src", "content");

export interface FileEntry<T> { id: string; file: string; data: T; body: string }

function split(file: string): { data: unknown; body: string } {
  const src = readFileSync(file, "utf8");
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(src);
  if (!m) return { data: undefined, body: src };
  // yaml 1.2 core schema: dates stay strings; the schema coerces them.
  return { data: parse(m[1]!), body: m[2]! };
}

function read<T>(dir: string, ext: RegExp, parser: (where: string, data: unknown) => T): FileEntry<T>[] {
  const abs = join(contentDir, dir);
  if (!existsSync(abs)) return [];
  return readdirSync(abs)
    .filter((f) => ext.test(f) && !f.startsWith("_"))
    .sort()
    .map((f) => {
      const file = join(abs, f);
      const { data, body } = split(file);
      return { id: basename(f).replace(ext, ""), file, data: parser(`src/content/${dir}/${f}`, data), body };
    });
}

export function readContent(): { projects: FileEntry<ProjectData>[]; articles: FileEntry<ArticleData>[]; studio: FileEntry<StudioKnowledgeData>[] } {
  const projects = read("projects", /\.mdx?$/, parseProject);
  const articles = read("writing", /\.mdx?$/, parseArticle);
  const studio = read("studio", /\.md$/, parseStudioKnowledge);
  checkReferences(projects, articles);
  return { projects, articles, studio };
}
