/**
 * Import boundary check (ARCHITECTURE.md §3 dependency rules). Static, no deps:
 * resolves each import specifier in src/ to a layer and rejects forbidden edges.
 * The build-time `server-only` guard backs this up for client bundles.
 *
 *   node scripts/check-boundaries.mjs [--self-test]
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";

const ROOT = resolve("src");

/** Layer of a file path relative to src/. */
function layer(rel) {
  const p = rel.split(sep).join("/");
  if (p.startsWith("features/studio/engine/")) return "engine";
  if (p.startsWith("features/")) return "features";
  if (p.startsWith("server/")) return "server";
  if (p.startsWith("shared/")) return "shared";
  if (p.startsWith("content/")) return "content";
  if (p.startsWith("app/api/")) return "api";
  if (p.startsWith("app/")) return "app";
  return "other";
}

/** Forbidden targets per source layer. Targets are layers or bare package prefixes. */
const RULES = {
  engine: ["server", "features", "app", "api", "content", "pkg:react", "pkg:react-dom", "pkg:@rive-app", "pkg:next", "pkg:cloudflare:workers", "pkg:server-only"],
  features: ["server", "app", "api", "pkg:cloudflare:workers", "pkg:server-only"],
  shared: ["server", "features", "engine", "app", "api", "content", "pkg:@rive-app", "pkg:cloudflare:workers", "pkg:server-only", "pkg:react-dom"],
  content: ["server", "features", "engine", "app", "api", "pkg:react-dom", "pkg:@rive-app"],
  server: ["features", "engine", "app", "api", "pkg:@rive-app", "pkg:react-dom", "pkg:react"],
  // Pages and layouts render public HTML: they never reach server modules (secrets, providers).
  app: ["server", "pkg:cloudflare:workers"],
  // Route handlers are the thin HTTP edge onto server modules; no UI code.
  api: ["features", "engine", "app", "pkg:@rive-app", "pkg:react-dom"],
  other: [],
};
// features/studio/engine is part of features, so features → engine is allowed; engine → other features is not.
const ENGINE_ALLOWED_FEATURE_IMPORTS = [];

function targetOf(spec, fromFile) {
  if (spec.startsWith("@/")) return { kind: "layer", layer: layer(spec.slice(2).split("/").join(sep)) };
  if (spec.startsWith(".")) return { kind: "layer", layer: layer(relative(ROOT, resolve(dirname(fromFile), spec))) };
  return { kind: "pkg", name: spec };
}

export function violations(files) {
  const out = [];
  for (const [file, src] of files) {
    const from = layer(relative(ROOT, file));
    const specs = [...src.matchAll(/(?:^|\n)\s*(?:import|export)\s[^'"]*?from\s*["']([^"']+)["']|(?:^|\n)\s*import\s*["']([^"']+)["']|import\(\s*["']([^"']+)["']\s*\)/g)].map((m) => m[1] ?? m[2] ?? m[3]);
    for (const spec of specs) {
      const t = targetOf(spec, file);
      for (const rule of RULES[from]) {
        const bad = rule.startsWith("pkg:")
          ? t.kind === "pkg" && (t.name === rule.slice(4) || t.name.startsWith(`${rule.slice(4)}/`))
          : t.kind === "layer" && t.layer === rule && !(from === "engine" && ENGINE_ALLOWED_FEATURE_IMPORTS.includes(spec));
        if (bad) out.push(`${relative(".", file)}: ${from} must not import ${spec}`);
      }
    }
  }
  return out;
}

const walk = (d) => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : /\.(ts|tsx|mts)$/.test(f) && !f.endsWith(".d.ts") ? [p] : []; });

if (process.argv.includes("--self-test")) {
  const f = (p, s) => [join(ROOT, p), s];
  const cases = [
    [f("features/studio/components/X.tsx", 'import { a } from "@/server/security/secrets.ts";'), 1],
    [f("features/studio/engine/x.ts", 'import { Rive } from "@rive-app/webgl2";'), 1],
    [f("features/studio/engine/x.ts", 'import { useState } from "react";'), 1],
    [f("server/providers/x.ts", 'import { RiveAdapter } from "../../features/studio/animation/rive-adapter.ts";'), 1],
    [f("shared/contracts/x.ts", 'import { env } from "cloudflare:workers";'), 1],
    [f("features/projects/x.ts", 'const m = import("@/server/conversation/turn.ts");'), 1],
    [f("features/studio/animation/x.ts", 'import { reduce } from "../engine/reducer.ts";'), 0],
    [f("server/conversation/x.ts", 'import { LIMITS } from "@/shared/contracts/protocol.ts";'), 0],
    [f("app/api/turn/route.ts", 'import { streamTurn } from "@/server/conversation/stream-turn.ts";'), 0],
    [f("app/work/page.tsx", 'import { serverConfig } from "@/server/security/secrets.ts";'), 1],
    [f("shared/seo/x.ts", 'import { getProjects } from "@/content/index.ts";'), 1],
    [f("features/projects/x.tsx", 'import { getProjects } from "@/content/index.ts";'), 0],
  ];
  let ok = true;
  for (const [file, want] of cases) {
    const got = violations([file]).length;
    if (got !== want) { ok = false; console.log(`self-test FAIL ${relative(ROOT, file[0])}: want ${want} got ${got}`); }
  }
  console.log(ok ? `PASS  boundary checker self-test (${cases.length} cases)` : "FAIL  boundary checker self-test");
  process.exit(ok ? 0 : 1);
}

const files = walk(ROOT).map((p) => [p, readFileSync(p, "utf8")]);
const v = violations(files);
for (const line of v) console.log(line);
console.log(v.length ? `FAIL  ${v.length} import boundary violation(s)` : `PASS  import boundaries (${files.length} files)`);
process.exit(v.length ? 1 : 0);
