import { SITE } from "@/shared/site.ts";

// Same format as the index @astrojs/sitemap wrote: one child sitemap.
export const dynamic = "force-static";

export function GET(): Response {
  const body = `<?xml version="1.0" encoding="UTF-8"?><sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><sitemap><loc>${SITE.url}/sitemap-0.xml</loc></sitemap></sitemapindex>`;
  return new Response(body, { headers: { "Content-Type": "application/xml" } });
}
