import { SITE, SOCIALS } from "@/shared/site.ts";

export interface ContactBlockProps {
  index?: string;
  headingLevel?: "h1" | "h2";
  /** Drop the top margin when the block leads the page. */
  flush?: boolean;
}

export function ContactBlock({ index, headingLevel: H = "h2", flush = false }: ContactBlockProps) {
  const linkedin = SOCIALS.find((s) => s.label === "LinkedIn");
  const github = SOCIALS.find((s) => s.label === "GitHub");
  return (
    <section aria-labelledby="contact-title" className={`container-site ${flush ? "pt-14 md:pt-20" : "mt-28 md:mt-36"}`}>
      <div className="border-t border-line pt-6">
        <p className="eyebrow">
          {index && (
            <>
              <span className="text-accent-ink">{index}</span> /{" "}
            </>
          )}
          Contact
        </p>
        <H id="contact-title" className="mt-8 max-w-4xl text-[clamp(2.2rem,1.4rem+3.4vw,4.25rem)] leading-[1.05] font-semibold tracking-[-0.03em] text-ink">
          Building something that needs to <span className="font-serif font-normal italic">understand</span> complex information? Let&apos;s talk.
        </H>
        <p className="mt-6 max-w-xl text-lg leading-relaxed text-muted">
          Open to AI and software engineering roles, technical collaborations and conversations about Learnly AI.
        </p>
        <div className="mt-10 flex flex-wrap items-center gap-3">
          <a href={`mailto:${SITE.email}`} className="btn btn-primary">
            <span className="sr-only">Email </span>
            {SITE.email}
          </a>
          {linkedin && (
            <a href={linkedin.href} className="btn btn-secondary" rel="me noopener">
              LinkedIn
            </a>
          )}
          {github && (
            <a href={github.href} className="btn btn-secondary" rel="me noopener">
              GitHub
            </a>
          )}
          <a href={SITE.resume} className="btn btn-secondary">
            Résumé <span className="text-xs text-subtle">PDF</span>
          </a>
        </div>
      </div>
    </section>
  );
}
