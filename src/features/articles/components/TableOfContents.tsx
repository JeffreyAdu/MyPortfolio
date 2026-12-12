import type { Heading } from "@/content/index.ts";

interface Props {
  headings: Heading[];
  /** Unique per instance — the TOC renders once for mobile and once for desktop. */
  id: string;
}

// Hoisted into <head> once by React, however many TOCs render.
const TOC_CSS = `.toc a[aria-current="true"]{color:var(--ink);border-color:var(--accent)}.toc ol a{margin-left:calc(-1rem - 1px);padding-left:1rem}.toc ol li.pl-7 a{margin-left:calc(-1.75rem - 1px);padding-left:1.75rem}`;

/** Section links (h2/h3). The active-section highlight is added by <TocScrollSpy />. */
export function TableOfContents({ headings, id }: Props) {
  const items = headings.filter((h) => h.depth === 2 || h.depth === 3);
  return (
    <nav aria-labelledby={id} className="toc text-sm">
      <style href="article-toc" precedence="default">
        {TOC_CSS}
      </style>
      <h2 id={id} className="eyebrow">
        On this page
      </h2>
      <ol className="mt-3 space-y-1.5 border-l border-line">
        {items.map((h) => (
          <li key={h.slug} className={h.depth === 3 ? "pl-7" : "pl-4"}>
            <a
              href={`#${h.slug}`}
              className="-ml-px block border-l border-transparent py-0.5 text-muted no-underline hover:text-ink"
              data-toc-link={h.slug}
            >
              {h.text}
            </a>
          </li>
        ))}
      </ol>
    </nav>
  );
}
