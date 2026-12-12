import { SITE } from "@/shared/site.ts";

// Same body and type as the previous site's /robots.txt.
export const dynamic = "force-static";

export function GET(): Response {
  const sitemap = new URL("sitemap-index.xml", `${SITE.url}/`);
  return new Response(`User-agent: *\nAllow: /\n\nSitemap: ${sitemap.href}\n`, {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
}
