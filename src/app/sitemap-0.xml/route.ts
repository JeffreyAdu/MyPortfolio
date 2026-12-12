import { articleHref, projectHref } from "@/content/helpers.ts";
import { getArticles, getProjects } from "@/content/index.ts";
import { SITE } from "@/shared/site.ts";

// Same format as @astrojs/sitemap's sitemap-0.xml: sorted <loc>-only entries.
// /ask/ is a redirect now, so it is no longer listed.
export const dynamic = "force-static";

const escapeXml = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");

export function GET(): Response {
  const paths = [
    "/",
    "/about/",
    "/contact/",
    "/work/",
    ...getProjects()
      .filter((p) => !p.data.draft)
      .map(projectHref),
    "/writing/",
    ...getArticles()
      .filter((a) => !a.data.draft)
      .map(articleHref),
  ];
  const urls = [...new Set(paths.map((p) => new URL(p, SITE.url).href))].sort();
  const body =
    `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:news="http://www.google.com/schemas/sitemap-news/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1" xmlns:video="http://www.google.com/schemas/sitemap-video/1.1">` +
    urls.map((u) => `<url><loc>${escapeXml(u)}</loc></url>`).join("") +
    `</urlset>`;
  return new Response(body, { headers: { "Content-Type": "application/xml" } });
}
