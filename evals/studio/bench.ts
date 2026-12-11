/**
 * Provider benchmark for Jeffrey AI (AI_ARCHITECTURE.md §4, "benchmark plan").
 * Runs every case against a running studio-api (wrangler dev) for each
 * provider:model, with TTS on mock so only the LLM is measured.
 *
 *   node evals/studio/bench.ts --providers anthropic:claude-haiku-5-5,openai:gpt-6-luna [--api http://127.0.0.1:8787]
 *
 * Model per run is taken from LLM_MODEL in .dev.vars (restart wrangler between models),
 * or set --providers to provider names only. Cases: evals/studio/seed-cases.json plus
 * evals/studio/cases/*.json (ChatGPT-owned). Automatic checks only; grounded accuracy
 * needs the human/LLM-judge pass described in the plan.
 */
import "../../services/studio-api/scripts/assert-tls.ts";
import { readFileSync, readdirSync, existsSync, writeFileSync, mkdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

interface Case { id: string; text: string; expect: { groundedness?: string[]; cites?: string[]; mustNotSay?: string[]; mustSay?: string[] } }
const here = dirname(fileURLToPath(import.meta.url));
const arg = (n: string, d: string) => { const i = process.argv.indexOf(`--${n}`); return i > 0 ? process.argv[i + 1]! : d; };
const api = arg("api", "http://127.0.0.1:8787");
const providers = arg("providers", "mock").split(",");
const cases: Case[] = [
  ...JSON.parse(readFileSync(join(here, "seed-cases.json"), "utf8")),
  ...(existsSync(join(here, "cases")) ? readdirSync(join(here, "cases")).filter((f) => f.endsWith(".json")).flatMap((f) => JSON.parse(readFileSync(join(here, "cases", f), "utf8"))) : []),
];
const world = { area: "workstation", spot: "standing", posture: "standing", visitorArea: "workstation", visibleTargets: [{ id: "workstation.monitorLeft", shows: ["*"] }, { id: "workstation.notebook", shows: [] }], focusProjectId: null, turn: 2, tourActive: false };

const rows = [];
for (const p of providers) {
  const [provider] = p.split(":");
  for (const c of cases) {
    const t0 = performance.now();
    const res = await fetch(`${api}/turn`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text: c.text, history: [], world, provider, tts: "mock" }) });
    const evs = (await res.text()).split("\n\n").map((b) => b.split("\n").find((l) => l.startsWith("data: "))).filter(Boolean).map((l) => JSON.parse(l!.slice(6)));
    const segs = evs.filter((e) => e.type === "segment").map((e) => e.segment);
    const reply = evs.find((e) => e.type === "reply");
    const usage = evs.find((e) => e.type === "usage");
    const metric = (n: string) => evs.find((e) => e.type === "metric" && e.name === n)?.ms ?? null;
    const speech = segs.map((s) => s.speech).join(" ");
    const cites = new Set(segs.flatMap((s) => s.citations));
    const fails: string[] = [];
    if (c.expect.groundedness && !c.expect.groundedness.includes(reply?.groundedness)) fails.push(`groundedness ${reply?.groundedness}`);
    for (const id of c.expect.cites ?? []) if (!cites.has(id)) fails.push(`missing cite ${id}`);
    for (const s of c.expect.mustNotSay ?? []) if (new RegExp(s, "i").test(speech)) fails.push(`said /${s}/`);
    for (const s of c.expect.mustSay ?? []) if (!new RegExp(s, "i").test(speech)) fails.push(`did not say /${s}/`);
    rows.push({
      provider: evs.find((e) => e.type === "turn")?.provider ?? p, case: c.id, pass: fails.length === 0, fails,
      ttftMs: metric("llm_ttft"), firstSegmentMs: metric("first_segment"), llmDoneMs: metric("llm_done"), wallMs: Math.round(performance.now() - t0),
      segments: segs.length, rejected: evs.filter((e) => e.type === "rejected").length, errors: evs.filter((e) => e.type === "error").map((e) => e.code),
      usage: usage && { in: usage.inputTokens, cached: usage.cachedInputTokens, out: usage.outputTokens }, speech,
    });
    console.log(`${p.padEnd(28)} ${c.id.padEnd(24)} ${fails.length ? "FAIL " + fails.join("; ") : "ok"}`);
  }
}
mkdirSync(join(here, "results"), { recursive: true });
writeFileSync(join(here, "results", `bench-${new Date().toISOString().replace(/[:.]/g, "-")}.json`), JSON.stringify(rows, null, 1));
