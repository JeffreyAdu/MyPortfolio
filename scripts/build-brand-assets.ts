/**
 * Renders the generated brand images into public/ before dev and build
 * (they were Astro build-time routes): /og/default.png, /favicon-32.png,
 * /apple-touch-icon.png, /icon-512.png, and a 1200×630 social card per project
 * cover at /og/work/<id>.jpg, plus /og/about.jpg from the portrait. Outputs are gitignored.
 *
 *   node scripts/build-brand-assets.ts
 */
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { parse } from "yaml";
import { monogramSvg, socialCardSvg } from "../src/shared/brand/marks.ts";
import { SITE } from "../src/shared/site.ts";

// sharp's published types don't resolve cleanly under TS 7 + bundler resolution;
// describe the small surface used here instead.
interface SharpChain {
  png(): SharpChain;
  jpeg(o: { quality: number }): SharpChain;
  resize(w: number, h: number, o: { fit: "cover" }): SharpChain;
  toBuffer(): Promise<Buffer>;
}
const sharp = createRequire(import.meta.url)("sharp") as (input: string | Buffer) => SharpChain;
const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const pub = join(root, "public");
mkdirSync(join(pub, "og", "work"), { recursive: true });

const png = (svg: string) => sharp(Buffer.from(svg)).png().toBuffer();
writeFileSync(join(pub, "og", "default.png"), await png(socialCardSvg({ title: SITE.name, subtitle: "Intelligent systems for complex information.", kicker: SITE.roles.join(" · ") })));
writeFileSync(join(pub, "favicon-32.png"), await png(monogramSvg(32)));
// iOS applies its own mask, so render a square tile.
writeFileSync(join(pub, "apple-touch-icon.png"), await png(monogramSvg(180, 0)));
writeFileSync(join(pub, "icon-512.png"), await png(monogramSvg(512)));

// About page social card from the portrait (the old site cropped it at build time).
writeFileSync(join(pub, "og", "about.jpg"), await sharp(join(root, "src", "assets", "images", "jeffrey-portrait.jpg")).resize(1200, 630, { fit: "cover" }).jpeg({ quality: 82 }).toBuffer());

const projects = join(root, "src", "content", "projects");
let cards = 0;
for (const f of readdirSync(projects).filter((n) => n.endsWith(".mdx"))) {
  const fm = /^---\r?\n([\s\S]*?)\r?\n---/.exec(readFileSync(join(projects, f), "utf8"));
  const cover = fm ? (parse(fm[1]!) as { cover?: string }).cover : undefined;
  if (!cover) continue;
  const id = f.replace(/\.mdx$/, "");
  const out = await sharp(resolve(projects, cover)).resize(1200, 630, { fit: "cover" }).jpeg({ quality: 82 }).toBuffer();
  writeFileSync(join(pub, "og", "work", `${id}.jpg`), out);
  cards++;
}
console.log(`brand assets: 4 icons/cards + ${cards} project cards`);
