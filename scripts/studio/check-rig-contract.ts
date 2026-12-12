/**
 * Verifies that a Rive art project satisfies the rig contract, so a new
 * character can replace the placeholder without code changes.
 *
 *   node scripts/studio/check-rig-contract.ts [tests/fixtures/rive/placeholder]
 *
 * Uses `rive --data-dump` (offline; no publish quota). Exit 1 on any mismatch.
 */
import { execFileSync } from "node:child_process";
import { readFileSync, mkdtempSync } from "node:fs";
import { join, resolve } from "node:path";
import { homedir, tmpdir } from "node:os";
import { RIG_CONTRACT, RIG_CONTRACT_PLANNED, RIG_CONTRACT_VERSION } from "../../src/features/studio/animation/rig-contract.ts";

const project = resolve(process.argv[2] ?? "tests/fixtures/rive/placeholder");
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
// v2 (planned) properties are optional, but if present they must have the right type and values.
const planned: string[] = [];
for (const [name, spec] of Object.entries(RIG_CONTRACT_PLANNED)) {
  const p = props.get(name);
  if (!p) continue;
  planned.push(name);
  expect(p.type === spec.type, `planned ${name} is ${p.type}, want ${spec.type}`);
  if ("values" in spec) {
    const missing = spec.values.filter((v) => !p.values?.includes(v));
    expect(!missing.length, `planned ${name} lacks enum values ${missing.join(", ")}`);
  }
}
console.log(`v2 planned properties present: ${planned.length ? planned.join(", ") : "none"} (of ${Object.keys(RIG_CONTRACT_PLANNED).length})`);
const extra = [...props.keys()].filter((k) => !(k in RIG_CONTRACT.properties) && !(k in RIG_CONTRACT_PLANNED));
if (extra.length) console.log(`note: extra properties (allowed, unused by code): ${extra.join(", ")}`);
if (errors.length) {
  console.error(`rig contract FAILED for ${project}:\n  ${errors.join("\n  ")}`);
  process.exit(1);
}
console.log(`rig contract v${RIG_CONTRACT_VERSION} OK: ${project} (${Object.keys(RIG_CONTRACT.properties).length} required properties)`);
