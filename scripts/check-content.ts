/**
 * Framework-neutral content validation (CI and `yarn check`): every project,
 * article and studio knowledge file must match the shared schema, references
 * must resolve, and approval metadata must be complete. Never edits content.
 *
 *   node scripts/check-content.ts
 */
import { readContent } from "./content-files.ts";

try {
  const { projects, articles, studio } = readContent();
  const problems: string[] = [];
  for (const s of studio) {
    // Approval is a pair: who and when. A half-filled entry is a mistake, not an approval.
    if (!!s.data.approvedBy !== !!s.data.approvedOn) problems.push(`src/content/studio/${s.id}.md: approvedBy and approvedOn must be set together`);
  }
  for (const p of projects) if (p.data.cover && !p.data.coverAlt) problems.push(`${p.id}: cover without coverAlt`);
  if (problems.length) {
    for (const p of problems) console.log(p);
    console.log(`FAIL  content: ${problems.length} problem(s)`);
    process.exit(1);
  }
  const approved = studio.filter((s) => s.data.approvedBy).length;
  console.log(`PASS  content: ${projects.length} projects (${projects.filter((p) => p.data.draft).length} draft), ${articles.length} articles (${articles.filter((a) => a.data.draft).length} draft), ${studio.length} studio entries (${approved} approved)`);
} catch (err) {
  console.log(`FAIL  content: ${(err as Error).message}`);
  process.exit(1);
}
