import type { APIRoute } from "astro";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { SITE } from "@/site.config";

/**
 * Legacy URL from the previous site (/assets/resumeupdated.pdf).
 * Emits a copy of the single source file in public/ at build time, so old links
 * keep working on any static host without host-specific redirect rules.
 */
export const GET: APIRoute = async () => {
  const pdf = await readFile(join(process.cwd(), "public", SITE.resume));
  return new Response(new Uint8Array(pdf), { headers: { "Content-Type": "application/pdf" } });
};
