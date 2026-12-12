import Link from "next/link";
import { articleHref, formatDate, readingTime } from "@/content/helpers.ts";
import type { Article } from "@/content/index.ts";

interface Props {
  article: Article;
  headingLevel?: "h2" | "h3";
}

export function ArticleRow({ article, headingLevel: H = "h3" }: Props) {
  const { data } = article;
  return (
    <li className="group relative grid gap-2 border-t border-line py-7 md:grid-cols-12 md:gap-8">
      <p className="font-mono text-xs text-subtle md:col-span-3 md:pt-2">
        <time dateTime={data.pubDate.toISOString()}>{formatDate(data.pubDate)}</time>
        <span aria-hidden="true"> · </span>
        {readingTime(article.body)} min read
        {data.draft && <span className="ml-2 text-accent-ink">DRAFT</span>}
      </p>
      <div className="md:col-span-9">
        <H className="font-serif text-2xl leading-snug tracking-tight text-ink sm:text-[1.75rem]">
          <Link href={articleHref(article)} className="no-underline after:absolute after:inset-0 group-hover:text-accent-ink">
            {data.title}
          </Link>
        </H>
        <p className="mt-2 max-w-2xl text-[0.9375rem] leading-relaxed text-muted">{data.description}</p>
        {data.tags.length > 0 && (
          <ul className="mt-3 flex flex-wrap gap-x-3 font-mono text-xs text-subtle" aria-label="Tags">
            {data.tags.map((t) => (
              <li key={t}>#{t}</li>
            ))}
          </ul>
        )}
      </div>
    </li>
  );
}
