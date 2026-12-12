/**
 * Page metadata with the same tags the previous site emitted (title template,
 * canonical, Open Graph, Twitter, article times, noindex). Pages call
 * `pageMetadata()` from `generateMetadata` or export its result as `metadata`.
 */
import type { Metadata } from "next";
import { SITE } from "@/shared/site.ts";

export interface SeoInput {
  /** Page title without the site suffix; omit for the site title. */
  title?: string | undefined;
  description?: string | undefined;
  /** Rooted path or absolute URL of a 1200×630 card. Defaults to /og/default.png. */
  image?: string | undefined;
  imageAlt?: string | undefined;
  type?: "website" | "article" | "profile";
  /** Rooted path, with trailing slash, or absolute URL. */
  canonical: string;
  article?: { publishedTime: Date; modifiedTime?: Date | undefined; tags?: string[] | undefined } | undefined;
  noindex?: boolean;
}

export const DEFAULT_OG_IMAGE = "/og/default.png";

export function pageMetadata(seo: SeoInput): Metadata {
  const description = seo.description ?? SITE.description;
  const isDefaultImage = !seo.image;
  const image = new URL(seo.image ?? DEFAULT_OG_IMAGE, SITE.url).href;
  const url = new URL(seo.canonical, SITE.url).href;
  const ogTitle = seo.title ?? SITE.title;
  const imageAlt = seo.imageAlt ?? (isDefaultImage ? `${SITE.name} — ${SITE.tagline}` : seo.title ? `${seo.title} — ${SITE.name}` : SITE.title);
  const images = [{ url: image, alt: imageAlt, width: 1200, height: 630 }];
  const type = seo.type ?? "website";

  const openGraph: NonNullable<Metadata["openGraph"]> =
    type === "article" && seo.article
      ? {
          type: "article",
          siteName: SITE.name,
          locale: SITE.locale,
          title: ogTitle,
          description,
          url,
          images,
          publishedTime: seo.article.publishedTime.toISOString(),
          ...(seo.article.modifiedTime ? { modifiedTime: seo.article.modifiedTime.toISOString() } : {}),
          authors: [SITE.url],
          ...(seo.article.tags?.length ? { tags: seo.article.tags } : {}),
        }
      : { type: type === "article" ? "article" : type, siteName: SITE.name, locale: SITE.locale, title: ogTitle, description, url, images };

  return {
    ...(seo.title ? { title: seo.title } : { title: { absolute: SITE.title } }),
    description,
    alternates: { canonical: url },
    authors: [{ name: SITE.name }],
    ...(seo.noindex ? { robots: { index: false, follow: true } } : {}),
    openGraph,
    twitter: {
      card: "summary_large_image",
      title: ogTitle,
      description,
      images: [{ url: image, alt: imageAlt }],
      ...(SITE.twitterHandle ? { site: SITE.twitterHandle, creator: SITE.twitterHandle } : {}),
    },
  };
}
