import type { Metadata } from "next";
import Link from "next/link";
import portrait from "@/assets/images/jeffrey-portrait.jpg";
import { education, experience, skills } from "@/content/profile.ts";
import { JsonLd } from "@/shared/components/JsonLd.tsx";
import { ContactBlock } from "@/shared/components/site/ContactBlock.tsx";
import { pageMetadata } from "@/shared/seo/metadata.ts";
import { graph, personSchema } from "@/shared/seo/schema.ts";
import { SITE, SOCIALS } from "@/shared/site.ts";

const OG_ALT = "Portrait of Jeffrey Adu at a desk in warm afternoon light.";

const seo = pageMetadata({
  title: "About",
  description:
    "Jeffrey Adu is an AI and software engineer in Ottawa and the founder of Learnly AI. Background, experience, education and how he works.",
  type: "profile",
  // 1200×630 card cropped from the portrait by scripts/build-brand-assets.ts, as before.
  image: "/og/about.jpg",
  imageAlt: OG_ALT,
  canonical: "/about/",
});

export const metadata: Metadata = seo;

const intro = SOCIALS.find((s) => s.label === "YouTube");

const principles = [
  {
    title: "Make the system legible",
    body: "If I can't draw the architecture and explain each arrow, it isn't ready. Clear boundaries make AI systems debuggable.",
  },
  {
    title: "Keep heavy work off the request path",
    body: "Ingestion, transcription and generation belong in background jobs. Users should never wait on a worker.",
  },
  {
    title: "Ground the model",
    body: "LLMs are most useful when they reason over the right context and show where an answer came from.",
  },
  {
    title: "Own it end to end",
    body: "From loosely defined requirements to deployment, iteration and handover to the people who'll run it.",
  },
];

export default function AboutPage() {
  return (
    <>
      <JsonLd data={graph({ ...personSchema(), mainEntityOfPage: `${SITE.url}/about/` })} />

      <div className="container-site pt-14 md:pt-20">
        <header className="grid gap-12 md:grid-cols-12 md:gap-8">
          <div className="md:col-span-7">
            <p className="eyebrow">About</p>
            <h1 className="mt-4 text-[clamp(2.4rem,1.6rem+3vw,4rem)] leading-[1.04] font-semibold tracking-[-0.03em] text-ink">
              Engineer by training, <span className="font-serif font-normal italic">builder</span> by temperament.
            </h1>
            <div className="mt-8 max-w-2xl space-y-5 font-serif text-xl leading-relaxed text-ink">
              <p>
                I&apos;m Jeffrey Adu, an AI and software engineer in {SITE.location}, and the founder of Learnly AI, an assessment and learning
                platform for educators and students.
              </p>
              <p>
                I started out modelling physical systems, earning a first-class degree in Petroleum Engineering at the University of
                Portsmouth. I taught myself software, then completed Computer Programming at Algonquin College. Today I build intelligent,
                human-centred systems: retrieval and ingestion pipelines, agentic workflows and realtime media processing.
              </p>
              <p className="text-muted">
                Outside of engineering I read business books and collect motivational quotes. Both keep me thinking about the long game.
              </p>
            </div>
            <div className="mt-9 flex flex-wrap gap-3">
              <a href={SITE.resume} className="btn btn-primary">
                Download résumé <span className="text-xs opacity-70">PDF</span>
              </a>
              {intro && (
                <a href={intro.href} className="btn btn-secondary" rel="noopener">
                  Watch my intro video <span className="sr-only">(YouTube)</span>
                  <span aria-hidden="true">↗</span>
                </a>
              )}
            </div>
          </div>

          <figure className="md:col-span-4 md:col-start-9">
            <img
              src={portrait.src}
              alt="Jeffrey Adu sitting at a desk with a laptop, in warm afternoon light."
              width={portrait.width}
              height={portrait.height}
              className="aspect-[4/5] w-full rounded-2xl border border-line object-cover"
              loading="eager"
              decoding="async"
            />
            <figcaption className="mt-3 font-mono text-xs text-subtle">Ottawa · Canada</figcaption>
          </figure>
        </header>

        <section aria-labelledby="principles-title" className="mt-28">
          <h2 id="principles-title" className="eyebrow border-t border-line pt-6">
            How I work
          </h2>
          <ol className="mt-8 grid gap-x-8 gap-y-10 sm:grid-cols-2 lg:grid-cols-4">
            {principles.map((p, i) => (
              <li key={p.title}>
                <p className="font-mono text-xs text-accent-ink" aria-hidden="true">
                  {String(i + 1).padStart(2, "0")}
                </p>
                <h3 className="mt-2 text-lg font-semibold tracking-tight text-ink">{p.title}</h3>
                <p className="mt-2 text-[0.9375rem] leading-relaxed text-muted">{p.body}</p>
              </li>
            ))}
          </ol>
        </section>

        <section aria-labelledby="experience-title" className="mt-28 grid gap-8 md:grid-cols-12">
          <h2 id="experience-title" className="eyebrow border-t border-line pt-6 md:col-span-3">
            Experience
          </h2>
          <ol className="md:col-span-9">
            {experience.map((r) => (
              <li key={`${r.title}-${r.org}`} className="grid gap-2 border-t border-line py-6 sm:grid-cols-9 sm:gap-8">
                <p className="font-mono text-xs text-subtle sm:col-span-2 sm:pt-1">{r.period}</p>
                <div className="sm:col-span-7">
                  <h3 className="text-lg font-semibold tracking-tight text-ink">
                    {r.title} <span className="font-normal text-muted">· {r.org}</span>
                  </h3>
                  <p className="mt-1.5 text-[0.9375rem] leading-relaxed text-muted">{r.summary}</p>
                  {r.project && (
                    <Link href={`/work/${r.project}/`} className="link mt-2 inline-block text-sm">
                      Case study<span className="sr-only">: {r.org}</span>
                    </Link>
                  )}
                </div>
              </li>
            ))}
          </ol>
        </section>

        <section aria-labelledby="education-title" className="mt-20 grid gap-8 md:grid-cols-12">
          <h2 id="education-title" className="eyebrow border-t border-line pt-6 md:col-span-3">
            Education
          </h2>
          <ul className="md:col-span-9">
            {education.map((e) => (
              <li key={e.credential} className="grid gap-2 border-t border-line py-6 sm:grid-cols-9 sm:gap-8">
                <p className="font-mono text-xs text-subtle sm:col-span-2 sm:pt-1">{e.period}</p>
                <p className="text-lg text-ink sm:col-span-7">
                  <span className="font-semibold tracking-tight">{e.credential}</span> <span className="text-muted">· {e.school}</span>
                </p>
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="skills-title" className="mt-20 grid gap-8 md:grid-cols-12">
          <h2 id="skills-title" className="eyebrow border-t border-line pt-6 md:col-span-3">
            Toolbox
          </h2>
          <dl className="md:col-span-9">
            {Object.entries(skills).map(([group, items]) => (
              <div key={group} className="grid gap-3 border-t border-line py-5 sm:grid-cols-9 sm:gap-8">
                <dt className="text-sm font-medium text-ink sm:col-span-2">{group}</dt>
                <dd className="flex flex-wrap gap-1.5 sm:col-span-7">
                  {items.map((s) => (
                    <span key={s} className="token">
                      {s}
                    </span>
                  ))}
                </dd>
              </div>
            ))}
          </dl>
        </section>
      </div>

      <ContactBlock />
    </>
  );
}
