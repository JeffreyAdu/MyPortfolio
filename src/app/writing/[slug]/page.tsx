import { notFound } from "next/navigation";
import { articleHref } from "@/content/helpers.ts";
import { getArticle, getArticles, getProject, type Article, type Project } from "@/content/index.ts";
import { ArticleLayout } from "@/features/articles/components/ArticleLayout.tsx";
import { JsonLd } from "@/shared/components/JsonLd.tsx";
import { mdxComponents } from "@/shared/components/mdx/index.ts";
import { pageMetadata } from "@/shared/seo/metadata.ts";
import { graph, personId, websiteId } from "@/shared/seo/schema.ts";
import { SITE } from "@/shared/site.ts";

type Params = { params: Promise<{ slug: string }> };

/** Newest first; drafts only in dev, so in production drafts 404 as before. */
export function generateStaticParams() {
  return getArticles().map((a) => ({ slug: a.id }));
}

const absoluteUrl = (article: Article) => new URL(articleHref(article), SITE.url).href;

export async function generateMetadata({ params }: Params) {
  const { slug } = await params;
  const article = getArticle(slug);
  if (!article) notFound();
  const { data } = article;
  return pageMetadata({
    title: data.title,
    description: data.description,
    type: "article",
    canonical: data.canonicalUrl ?? articleHref(article),
    // The loader resolves only `cover`; `ogImage` paths are not resolved yet (no article sets either).
    image: article.cover?.src,
    imageAlt: data.coverAlt,
    article: { publishedTime: data.pubDate, modifiedTime: data.updatedDate, tags: data.tags },
    noindex: data.draft,
  });
}

function articleJsonLd(article: Article) {
  const { data } = article;
  const url = absoluteUrl(article);
  const canonical = data.canonicalUrl ?? url;
  return graph(
    {
      "@type": "BlogPosting",
      "@id": `${url}#article`,
      headline: data.title,
      description: data.description,
      url,
      mainEntityOfPage: canonical,
      datePublished: data.pubDate.toISOString(),
      dateModified: (data.updatedDate ?? data.pubDate).toISOString(),
      author: { "@id": personId },
      publisher: { "@id": personId },
      isPartOf: { "@id": websiteId },
      keywords: data.tags.join(", "),
      wordCount: article.body.split(/\s+/).length,
      inLanguage: "en",
    },
    {
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Writing", item: `${SITE.url}/writing/` },
        { "@type": "ListItem", position: 2, name: data.title, item: url },
      ],
    },
  );
}

export default async function ArticlePage({ params }: Params) {
  const { slug } = await params;
  const articles = getArticles();
  const i = articles.findIndex((a) => a.id === slug);
  const article = articles[i];
  if (!article) notFound();

  const next = articles[i - 1];
  const prev = articles[i + 1];
  // getProject() already hides draft projects outside dev.
  const relatedProjects = article.data.relatedProjects.map((id) => getProject(id)).filter((p): p is Project => !!p);

  return (
    <>
      <JsonLd data={articleJsonLd(article)} />
      <ArticleLayout article={article} relatedProjects={relatedProjects} prev={prev} next={next}>
        <article.Content components={mdxComponents} />
      </ArticleLayout>
    </>
  );
}
