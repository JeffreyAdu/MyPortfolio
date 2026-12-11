/**
 * Compiles approved knowledge into services/studio-api/generated/corpus.json.
 *
 *   node scripts/studio/build-corpus.ts
 *
 * Sources: non-draft `projects` (already public on the site) and `studio`
 * entries that carry approvedBy. Output is gitignored and rebuilt before the
 * Worker runs. Ids: `project:<slug>`, `studio:<file>`.
 */
import { readFileSync, readdirSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { join, basename, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { parse } from "yaml";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const out = join(root, "services", "studio-api", "generated", "corpus.json");

export interface CorpusEntry {
  id: string;
  kind: "project" | "fact" | "faq" | "persona" | "boundary";
  title: string;
  text: string;
}

function split(src: string): { data: Record<string, unknown>; body: string } {
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(src);
  if (!m) return { data: {}, body: src };
  return { data: (parse(m[1]!) ?? {}) as Record<string, unknown>, body: m[2]! };
}

/** MDX → plain prose: drop imports, JSX comments, components, code fences, markdown syntax. */
function prose(body: string): string {
  return body
    .replace(/^import .*$/gm, "")
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, "")
    .replace(/```[\s\S]*?```/g, "")
    .replace(/<[A-Z][\s\S]*?\/>/g, "")
    .replace(/<\/?[A-Za-z][^>]*>/g, "")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/^#{1,6}\s*/gm, "")
    .replace(/[*_`]/g, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

const files = (dir: string, ext: RegExp) =>
  existsSync(dir) ? readdirSync(dir).filter((f) => ext.test(f) && !f.startsWith("_")).map((f) => join(dir, f)) : [];

const entries: CorpusEntry[] = [];

for (const f of files(join(root, "src", "content", "projects"), /\.mdx?$/)) {
  const { data, body } = split(readFileSync(f, "utf8"));
  if (data.draft === true) continue;
  const slug = basename(f).replace(/\.mdx?$/, "");
  const facts = [
    `Project: ${data.title}.`,
    data.description && `Summary: ${data.description}`,
    data.problem && `Problem: ${data.problem}`,
    data.role && `Jeffrey's role: ${data.role}${data.organization ? ` at ${data.organization}` : ""}.`,
    data.status && `Status: ${data.status}.`,
    Array.isArray(data.technologies) && data.technologies.length && `Technologies: ${data.technologies.join(", ")}.`,
    Array.isArray(data.outcomes) &&
      data.outcomes.length &&
      `Outcomes: ${(data.outcomes as { value?: string; label: string }[]).map((o) => (o.value ? `${o.value} ${o.label}` : o.label)).join("; ")}.`,
  ].filter(Boolean);
  entries.push({ id: `project:${slug}`, kind: "project", title: String(data.title), text: `${facts.join("\n")}\n\n${prose(body)}` });
}

let skipped = 0;
for (const f of files(join(root, "src", "content", "studio"), /\.md$/)) {
  const { data, body } = split(readFileSync(f, "utf8"));
  if (!data.approvedBy) {
    skipped++;
    continue;
  }
  entries.push({
    id: `studio:${basename(f, ".md")}`,
    kind: data.kind as CorpusEntry["kind"],
    title: String(data.title),
    text: prose(body),
  });
}

entries.sort((a, b) => a.id.localeCompare(b.id));
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, JSON.stringify({ version: 1, entries }, null, 1));
const chars = entries.reduce((n, e) => n + e.text.length, 0);
console.log(`corpus: ${entries.length} entries, ${chars} chars (~${Math.round(chars / 4)} tokens), ${skipped} unapproved skipped → ${out}`);
