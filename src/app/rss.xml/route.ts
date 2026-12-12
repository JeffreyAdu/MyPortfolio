import { articleHref } from "@/content/helpers.ts";
import { getArticles } from "@/content/index.ts";
import { SITE } from "@/shared/site.ts";

/**
 * The writing feed, byte-compatible with what @astrojs/rss produced:
 * channel title/description/link/language, then one <item> per published
 * article (title, link, guid, description, pubDate, category…, author).
 */
export const dynamic = "force-static";

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/'/g, "&apos;").replace(/"/g, "&quot;");

const el = (tag: string, text: string) => `<${tag}>${esc(text)}</${tag}>`;

export function GET(): Response {
  const articles = getArticles().filter((a) => !a.data.draft);
  const items = articles.map((a) => {
    const link = new URL(articleHref(a), SITE.url).href;
    return (
      "<item>" +
      el("title", a.data.title) +
      el("link", link) +
      `<guid isPermaLink="true">${esc(link)}</guid>` +
      el("description", a.data.description) +
      el("pubDate", a.data.pubDate.toUTCString()) +
      a.data.tags.map((t) => el("category", t)).join("") +
      el("author", `${SITE.email} (${SITE.name})`) +
      "</item>"
    );
  });
  const body =
    `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel>` +
    el("title", `${SITE.name} — Writing`) +
    el("description", "Engineering writing on AI systems, retrieval, agents and product engineering.") +
    el("link", `${SITE.url}/`) +
    "<language>en</language>" +
    items.join("") +
    "</channel></rss>";
  return new Response(body, { headers: { "Content-Type": "application/xml" } });
}
