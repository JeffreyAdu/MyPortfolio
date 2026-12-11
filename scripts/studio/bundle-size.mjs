import { build } from "vite";
import { gzipSync, brotliCompressSync } from "node:zlib";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
// Builds the lab entry with production settings and prints raw/gzip/brotli sizes.
//   node scripts/studio/bundle-size.mjs <outDir>
const root = process.cwd(), out = process.argv[2];
await build({ root, logLevel: "warn", configFile: false, build: { outDir: out, emptyOutDir: true, assetsInlineLimit: 0, rollupOptions: { input: join(root, "src/studio/lab/main.ts") } } });
const walk = (d) => readdirSync(d).flatMap((f) => statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : [join(d, f)]);
for (const f of walk(out)) { const b = readFileSync(f); console.log(f.slice(out.length+1).padEnd(48), String(b.length).padStart(9), "gz", String(gzipSync(b,{level:9}).length).padStart(8), "br", String(brotliCompressSync(b).length).padStart(8)); }
