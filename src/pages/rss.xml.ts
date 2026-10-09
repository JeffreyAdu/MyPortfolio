import rss from "@astrojs/rss";
import type { APIContext } from "astro";
import { articleHref, getArticles } from "@/lib/content";
import { SITE } from "@/site.config";

export async function GET(context: APIContext) {
  const articles = (await getArticles()).filter((a) => !a.data.draft);

  return rss({
    title: `${SITE.name} — Writing`,
    description: "Engineering writing on AI systems, retrieval, agents and product engineering.",
    site: context.site ?? SITE.url,
    trailingSlash: true,
    items: articles.map((a) => ({
      title: a.data.title,
      description: a.data.description,
      pubDate: a.data.pubDate,
      link: articleHref(a),
      categories: a.data.tags,
      author: `${SITE.email} (${SITE.name})`,
    })),
    customData: `<language>en</language>`,
  });
}
