/**
 * Compiles approved knowledge into src/server/knowledge/corpus.json (gitignored,
 * rebuilt before dev and build; read only by server code).
 *
 *   node scripts/studio/build-corpus.ts
 *
 * Sources: non-draft `projects` (already public on the site) and `studio`
 * entries that carry approvedBy. Front matter is validated against the shared
 * content schema. Ids: `project:<slug>`, `studio:<file>`.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { readContent, root } from "../content-files.ts";

const out = join(root, "src", "server", "knowledge", "corpus.json");

export interface CorpusEntry {
  id: string;
  kind: "project" | "fact" | "faq" | "persona" | "boundary";
  title: string;
  text: string;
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

const { projects, studio } = readContent();
const entries: CorpusEntry[] = [];

for (const { id, data, body } of projects) {
  if (data.draft) continue;
  const facts = [
    `Project: ${data.title}.`,
    data.description && `Summary: ${data.description}`,
    data.problem && `Problem: ${data.problem}`,
    data.role && `Jeffrey's role: ${data.role}${data.organization ? ` at ${data.organization}` : ""}.`,
    data.status && `Status: ${data.status}.`,
    data.technologies.length && `Technologies: ${data.technologies.join(", ")}.`,
    data.outcomes.length && `Outcomes: ${data.outcomes.map((o) => (o.value ? `${o.value} ${o.label}` : o.label)).join("; ")}.`,
  ].filter(Boolean);
  entries.push({ id: `project:${id}`, kind: "project", title: data.title, text: `${facts.join("\n")}\n\n${prose(body)}` });
}

let skipped = 0;
for (const { id, data, body } of studio) {
  if (!data.approvedBy) {
    skipped++;
    continue;
  }
  entries.push({ id: `studio:${id}`, kind: data.kind, title: data.title, text: prose(body) });
}

entries.sort((a, b) => a.id.localeCompare(b.id));
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, JSON.stringify({ version: 1, entries }, null, 1));
const chars = entries.reduce((n, e) => n + e.text.length, 0);
console.log(`corpus: ${entries.length} entries, ${chars} chars (~${Math.round(chars / 4)} tokens), ${skipped} unapproved skipped → ${out}`);
