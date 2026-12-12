/**
 * Guarded round trip between an RML art project in Git and its Rive file
 * (edited visually in the Rive Editor). Wraps `rive push` / `rive pull`, which
 * on their own overwrite without checking anything.
 *
 *   node scripts/studio/rive-sync.ts status <dir>
 *   node scripts/studio/rive-sync.ts pull   <dir>            # editor → RML (then review `git diff`, commit)
 *   node scripts/studio/rive-sync.ts push   <dir> [--project=<id> --folder=<id>]   # RML → editor
 *
 * Protections:
 *  1. Git: pull and push refuse if <dir> has uncommitted changes, so every
 *     overwrite is a reviewable, revertible diff.
 *  2. Remote drift: the hash of the remote file (in pulled form) is recorded in
 *     <dir>/.rive-sync.json after each sync. push first pulls the remote into a
 *     temp dir and refuses if it changed since (someone edited in the editor):
 *     pull, review, commit, then push.
 *  3. Scope: only projects in art/studio/rive-sync.config.json `allowedProjects`
 *     may be pushed to, and `protectedFiles` (pre-existing work such as the
 *     Learnly scenes) can never be linked, pushed or pulled over.
 */
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { cpSync, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join, relative, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { parse } from "yaml";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const rive = process.env.RIVE_BIN ?? join(homedir(), ".rive", "bin", process.platform === "win32" ? "rive.exe" : "rive");
const config = JSON.parse(readFileSync(join(root, "art", "studio", "rive-sync.config.json"), "utf8")) as {
  allowedProjects: number[];
  protectedFiles: number[];
};

const [cmd, dirArg, ...rest] = process.argv.slice(2);
const flag = (n: string) => rest.find((a) => a.startsWith(`--${n}=`))?.split("=")[1];
if (!cmd || !dirArg) die("usage: rive-sync <status|pull|push> <dir> [--project=<id> --folder=<id>]");
const dir = resolve(dirArg);
const stateFile = join(dir, ".rive-sync.json");

function die(msg: string): never {
  console.error(`rive-sync: ${msg}`);
  process.exit(1);
}
function link(d: string): { fileId: number | undefined; projectId: number | undefined } {
  const y = (parse(readFileSync(join(d, "rive.yaml"), "utf8")) ?? {}) as { push?: Record<string, unknown> };
  const p = y.push ?? {};
  const num = (v: unknown) => (v == null ? undefined : Number(v));
  return { fileId: num(p.fileId ?? p.file_id ?? p.file), projectId: num(p.projectId ?? p.project_id ?? p.project) };
}
function gitDirty(d: string): string {
  return execFileSync("git", ["status", "--porcelain", "--", relative(root, d) || "."], { cwd: root, encoding: "utf8" }).trim();
}
/** Hash of everything the remote round-trip owns: markup, scripts, shaders, assets. Not rive.yaml, build/ or sync state. */
function hashProject(d: string): string {
  const h = createHash("sha256");
  const walk = (p: string): string[] =>
    readdirSync(p).sort().flatMap((f) => {
      if (["build", ".libraries", "rive.yaml", ".rive-sync.json", ".gitignore", "AGENTS.md", "CLAUDE.md", "shots"].includes(f)) return [];
      const full = join(p, f);
      return statSync(full).isDirectory() ? walk(full) : [full];
    });
  for (const f of walk(d)) h.update(relative(d, f).replace(/\\/g, "/")).update("\0").update(readFileSync(f)).update("\0");
  return h.digest("hex");
}
function remoteHash(d: string): string {
  const tmp = mkdtempSync(join(tmpdir(), "rive-sync-"));
  try {
    cpSync(join(d, "rive.yaml"), join(tmp, "rive.yaml"));
    execFileSync(rive, ["pull", tmp, "--yes", "--quiet"], { stdio: ["ignore", "ignore", "inherit"] });
    return hashProject(tmp);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}
function guardScope(l: { fileId: number | undefined; projectId: number | undefined }) {
  if (l.fileId && config.protectedFiles.includes(l.fileId)) die(`file ${l.fileId} is protected (pre-existing work). Refusing.`);
  if (l.projectId && !config.allowedProjects.includes(l.projectId)) die(`project ${l.projectId} is not in allowedProjects (art/studio/rive-sync.config.json).`);
}
const save = (s: object) => writeFileSync(stateFile, JSON.stringify(s, null, 2) + "\n");
const state = existsSync(stateFile) ? (JSON.parse(readFileSync(stateFile, "utf8")) as { remoteHash?: string; fileId?: number; at?: string }) : {};

const l = link(dir);
if (cmd === "status") {
  console.log({ dir, link: l, lastSync: state, localHash: hashProject(dir), gitDirty: gitDirty(dir) || "clean" });
  process.exit(0);
}
if (gitDirty(dir)) die(`uncommitted changes in ${relative(root, dir)}. Commit or stash first so the overwrite is reviewable.`);

if (cmd === "pull") {
  if (!l.fileId) die("project is not linked to a Rive file yet (push first).");
  guardScope(l);
  execFileSync(rive, ["pull", dir, "--yes"], { stdio: "inherit" });
  save({ fileId: l.fileId, remoteHash: hashProject(dir), at: new Date().toISOString(), by: "pull" });
  console.log(`pulled. Review with: git diff -- ${relative(root, dir)}`);
} else if (cmd === "push") {
  if (l.fileId) {
    guardScope(l);
    if (!state.remoteHash) die("no sync baseline: run `pull` first so editor work is never overwritten blind.");
    const now = remoteHash(dir);
    if (now !== state.remoteHash) die("the Rive file changed since the last sync (edited in the editor?). Run `pull`, review, commit, then push.");
  } else {
    const project = Number(flag("project"));
    if (!project || !config.allowedProjects.includes(project)) die("first push needs --project=<id> from allowedProjects (and --folder=<id>).");
  }
  const args = ["push", dir, "--yes", `--name=rive-sync ${new Date().toISOString()}`];
  if (!l.fileId) args.push(`--project=${flag("project")}`, ...(flag("folder") ? [`--folder=${flag("folder")}`] : []));
  execFileSync(rive, args, { stdio: "inherit" });
  const after = link(dir);
  guardScope(after);
  // Baseline = remote content in pulled form (push converts RML → .rev, so formatting may differ from the source).
  save({ fileId: after.fileId, remoteHash: remoteHash(dir), at: new Date().toISOString(), by: "push" });
  console.log(`pushed to file ${after.fileId}. Commit rive.yaml and .rive-sync.json.`);
} else die(`unknown command ${cmd}`);
