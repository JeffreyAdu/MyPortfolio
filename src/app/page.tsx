import Link from "next/link";
import { getProjects } from "@/content/index.ts";
import { Studio } from "@/features/studio/components/Studio.tsx";
import { JsonLd } from "@/shared/components/JsonLd.tsx";
import { pageMetadata } from "@/shared/seo/metadata.ts";
import { graph, personSchema, websiteSchema } from "@/shared/seo/schema.ts";
import { SITE } from "@/shared/site.ts";

export const metadata = pageMetadata({ canonical: "/" });

/**
 * Studio-first root (ARCHITECTURE.md §1). The studio is the primary experience;
 * everything it can show is also one click away below, with no AI or tour needed.
 */
export default function StudioPage() {
  const projects = getProjects();
  return (
    <>
      <JsonLd data={graph(personSchema(), websiteSchema())} />
      <div className="container-site grid gap-6 pt-6">
        <header className="grid gap-2">
          <h1 className="text-2xl font-semibold tracking-tight text-ink">Inside Jeffrey&apos;s studio</h1>
          <p className="max-w-2xl text-muted">
            The studio&apos;s guide will be an AI version of {SITE.name} with a synthetic voice, answering only from approved material about his work. Nothing plays until you ask.
          </p>
        </header>

        <Studio />

        <nav aria-labelledby="explore-title" className="grid gap-3 border-t border-line pt-6">
          <h2 id="explore-title" className="text-sm font-medium text-muted">
            Explore without the guide
          </h2>
          <ul className="grid gap-x-8 gap-y-2 sm:grid-cols-2">
            {projects.map((p) => (
              <li key={p.id}>
                <Link href={`/work/${p.id}/`} className="text-ink">
                  {p.data.title}
                </Link>
                <span className="text-subtle"> — {p.data.description}</span>
              </li>
            ))}
          </ul>
          <p className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
            <Link href="/work/">All work</Link>
            <Link href="/writing/">Writing</Link>
            <Link href="/about/">About</Link>
            <a href={SITE.resume}>Résumé (PDF)</a>
            <Link href="/contact/">Contact</Link>
          </p>
        </nav>
      </div>
    </>
  );
}
