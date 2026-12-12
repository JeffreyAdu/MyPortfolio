import { Fragment, type ReactNode } from "react";
import Link from "next/link";
import { articleHref, formatDate, projectHref, readingTime } from "@/content/helpers.ts";
import type { Article, Project } from "@/content/index.ts";
import { SITE } from "@/shared/site.ts";
import { CodeCopy } from "./CodeCopy.tsx";
import { TableOfContents } from "./TableOfContents.tsx";
import { TocScrollSpy } from "./TocScrollSpy.tsx";

interface Props {
  article: Article;
  relatedProjects: Project[];
  prev?: Article | undefined;
  next?: Article | undefined;
  children: ReactNode;
}

const PLATFORM = {
  medium: "Medium",
  devto: "DEV",
  linkedin: "LinkedIn",
  hashnode: "Hashnode",
  other: "Elsewhere",
} as const;

/** The TOC shows only when enabled and the article has at least three sections. */
export const showsToc = (article: Article) => article.data.toc && article.headings.filter((h) => h.depth === 2).length >= 3;

export function ArticleLayout({ article, relatedProjects, prev, next, children }: Props) {
  const { data, headings } = article;
  const minutes = readingTime(article.body);
  const showToc = showsToc(article);

  return (
    <article className="container-site pt-10 md:pt-16" aria-labelledby="article-title">
      <header className="max-w-4xl">
        <nav aria-label="Breadcrumb" className="eyebrow">
          <Link href="/writing/" className="no-underline hover:text-ink">
            Writing
          </Link>
          {data.draft && <span className="ml-3 text-accent-ink">Draft — not published</span>}
        </nav>
        <h1
          id="article-title"
          className="mt-6 text-[clamp(2.2rem,1.5rem+3vw,3.75rem)] leading-[1.06] font-semibold tracking-[-0.03em] text-ink"
        >
          {data.title}
        </h1>
        <p className="mt-5 max-w-3xl font-serif text-xl leading-relaxed text-muted sm:text-2xl">{data.description}</p>
        <p className="mt-8 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-line pt-5 font-mono text-xs text-subtle">
          <span className="text-ink">{SITE.name}</span>
          <time dateTime={data.pubDate.toISOString()}>{formatDate(data.pubDate)}</time>
          {data.updatedDate && (
            <span>
              Updated <time dateTime={data.updatedDate.toISOString()}>{formatDate(data.updatedDate)}</time>
            </span>
          )}
          <span>{minutes} min read</span>
          {data.tags.length > 0 && <span>{data.tags.map((t) => `#${t}`).join("  ")}</span>}
        </p>
      </header>

      {article.cover && data.coverAlt && (
        <img
          src={article.cover.src}
          {...(article.cover.width ? { width: article.cover.width } : {})}
          {...(article.cover.height ? { height: article.cover.height } : {})}
          alt={data.coverAlt}
          className="mt-12 w-full rounded-2xl border border-line"
          loading="eager"
          decoding="async"
        />
      )}

      <div className="mt-12 grid gap-10 lg:grid-cols-12 lg:gap-8">
        {showToc && (
          <>
            <details className="rounded-xl border border-line bg-raised p-4 lg:hidden">
              <summary className="cursor-pointer text-sm font-medium text-ink">On this page</summary>
              <div className="mt-3">
                <TableOfContents headings={headings} id="toc-mobile" />
              </div>
            </details>
            <aside className="hidden lg:order-2 lg:col-span-3 lg:col-start-10 lg:block">
              <div className="sticky top-24">
                <TableOfContents headings={headings} id="toc-desktop" />
              </div>
            </aside>
            <TocScrollSpy />
          </>
        )}

        <div className="prose min-w-0 lg:order-1 lg:col-span-8" data-article-body>
          {children}
        </div>
        <CodeCopy />
      </div>

      <footer className="mt-20 max-w-[48rem] space-y-10">
        {data.syndication.length > 0 && (
          <p className="text-sm text-muted">
            Also published on:{" "}
            {data.syndication.map((s, i) => (
              <Fragment key={s.url}>
                {i > 0 && ", "}
                <a className="link" href={s.url} rel="noopener">
                  {PLATFORM[s.platform]}
                </a>
              </Fragment>
            ))}
          </p>
        )}

        {relatedProjects.length > 0 && (
          <section aria-labelledby="related-projects-title">
            <h2 id="related-projects-title" className="eyebrow">
              Related projects
            </h2>
            <ul className="mt-3 grid gap-3 sm:grid-cols-2">
              {relatedProjects.map((p) => (
                <li key={p.id}>
                  <Link
                    href={projectHref(p)}
                    className="group block h-full rounded-xl border border-line bg-raised p-4 no-underline hover:border-line-strong"
                  >
                    <span className="font-semibold text-ink group-hover:text-accent-ink">
                      {p.data.title}{" "}
                      <span className="arrow" aria-hidden="true">
                        →
                      </span>
                    </span>
                    <span className="mt-1 block text-sm text-muted">{p.data.description}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}

        <nav aria-label="More writing" className="grid gap-4 border-t border-line pt-8 sm:grid-cols-2">
          {next ? (
            <Link href={articleHref(next)} className="group no-underline">
              <span className="eyebrow">← Newer</span>
              <span className="mt-2 block font-serif text-xl text-ink group-hover:text-accent-ink">{next.data.title}</span>
            </Link>
          ) : (
            <span />
          )}
          {prev && (
            <Link href={articleHref(prev)} className="group no-underline sm:text-right">
              <span className="eyebrow">Older →</span>
              <span className="mt-2 block font-serif text-xl text-ink group-hover:text-accent-ink">{prev.data.title}</span>
            </Link>
          )}
        </nav>
      </footer>
    </article>
  );
}
