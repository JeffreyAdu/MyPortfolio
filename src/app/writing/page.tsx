import { getAnnouncedDrafts, getArticles } from "@/content/index.ts";
import { ArticleRow } from "@/features/articles/components/ArticleRow.tsx";
import { pageMetadata } from "@/shared/seo/metadata.ts";

export const metadata = pageMetadata({
  title: "Writing",
  description:
    "Long-form engineering writing by Jeffrey Adu on retrieval, agentic systems, AI product engineering and the architecture behind his projects.",
  canonical: "/writing/",
});

export default function WritingPage() {
  const articles = getArticles();
  const upcoming = getAnnouncedDrafts();

  return (
    <div className="container-site pt-14 md:pt-20">
      <header className="grid gap-8 md:grid-cols-12">
        <div className="md:col-span-8">
          <p className="eyebrow">Writing</p>
          <h1 className="mt-4 text-[clamp(2.4rem,1.6rem+3vw,4rem)] leading-[1.04] font-semibold tracking-[-0.03em] text-ink">
            Engineering notes, <span className="font-serif font-normal italic">written in depth</span>.
          </h1>
          <p className="mt-6 max-w-2xl text-lg leading-relaxed text-muted">
            How the systems behind my work are designed, what broke, and what I&apos;d change. Published here first.
          </p>
        </div>
        <div className="flex items-end md:col-span-4 md:justify-end">
          {/* A feed, not a page: plain link, no client-side navigation. */}
          <a href="/rss.xml" className="btn btn-secondary">
            <svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" aria-hidden="true">
              <circle cx="5" cy="19" r="2"></circle>
              <path d="M3 10a11 11 0 0 1 11 11h-3a8 8 0 0 0-8-8v-3Zm0-7a18 18 0 0 1 18 18h-3A15 15 0 0 0 3 6V3Z"></path>
            </svg>
            RSS feed
          </a>
        </div>
      </header>

      <section aria-labelledby="articles-title" className="mt-16">
        <h2 id="articles-title" className="sr-only">
          Articles
        </h2>
        {articles.length > 0 ? (
          <ul>
            {articles.map((a) => (
              <ArticleRow key={a.id} article={a} headingLevel="h3" />
            ))}
          </ul>
        ) : (
          <p className="text-muted">The first articles are on their way.</p>
        )}
      </section>

      {upcoming.length > 0 && (
        <section aria-labelledby="upcoming-title" className="mt-16 border-t border-line pt-6">
          <h2 id="upcoming-title" className="eyebrow">
            In progress
          </h2>
          <ul className="mt-4 space-y-3">
            {upcoming.map((a) => (
              <li key={a.id}>
                <p className="font-serif text-2xl text-muted">{a.data.title}</p>
                <p className="mt-1 text-sm text-subtle">{a.data.description}</p>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
