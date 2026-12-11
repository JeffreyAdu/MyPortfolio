/**
 * Verifies that a Rive art project satisfies the rig contract, so a new
 * character can replace the placeholder without code changes.
 *
 *   node scripts/studio/check-rig-contract.ts [art/studio/placeholder]
 *
 * Uses `rive --data-dump` (offline; no publish quota). Exit 1 on any mismatch.
 */
import { execFileSync } from "node:child_process";
import { readFileSync, mkdtempSync } from "node:fs";
import { join, resolve } from "node:path";
import { homedir, tmpdir } from "node:os";
import { RIG_CONTRACT } from "../../src/studio/render/rig-contract.ts";

const project = resolve(process.argv[2] ?? "art/studio/placeholder");
const rive = process.env.RIVE_BIN ?? join(homedir(), ".rive", "bin", process.platform === "win32" ? "rive.exe" : "rive");
const out = join(mkdtempSync(join(tmpdir(), "rig-")), "dump.json");
execFileSync(rive, [".", "--verify"], { cwd: project, stdio: "inherit" });
execFileSync(rive, [".", `--data-dump=${out}`], { cwd: project, stdio: "ignore" });

interface Prop { name: string; type: string; values?: string[] }
const dump = JSON.parse(readFileSync(out, "utf8")) as { artboard: string; stateMachine: string; viewModel: { viewModel: string; properties: Prop[] } };
const errors: string[] = [];
const expect = (ok: boolean, msg: string) => ok || errors.push(msg);

expect(dump.artboard === RIG_CONTRACT.artboard, `artboard is "${dump.artboard}", want "${RIG_CONTRACT.artboard}"`);
expect(dump.stateMachine === RIG_CONTRACT.stateMachine, `state machine is "${dump.stateMachine}", want "${RIG_CONTRACT.stateMachine}"`);
expect(dump.viewModel?.viewModel === RIG_CONTRACT.viewModel, `view model is "${dump.viewModel?.viewModel}", want "${RIG_CONTRACT.viewModel}"`);
const props = new Map((dump.viewModel?.properties ?? []).map((p) => [p.name, p]));
for (const [name, spec] of Object.entries(RIG_CONTRACT.properties)) {
  const p = props.get(name);
  if (!p) { errors.push(`missing property ${name}`); continue; }
  expect(p.type === spec.type, `${name} is ${p.type}, want ${spec.type}`);
  if ("values" in spec) {
    const missing = spec.values.filter((v) => !p.values?.includes(v));
    expect(!missing.length, `${name} lacks enum values ${missing.join(", ")}`);
  }
}
const extra = [...props.keys()].filter((k) => !(k in RIG_CONTRACT.properties));
if (extra.length) console.log(`note: extra properties (allowed, unused by code): ${extra.join(", ")}`);
if (errors.length) {
  console.error(`rig contract FAILED for ${project}:\n  ${errors.join("\n  ")}`);
  process.exit(1);
}
console.log(`rig contract OK: ${project} (${Object.keys(RIG_CONTRACT.properties).length} properties)`);
