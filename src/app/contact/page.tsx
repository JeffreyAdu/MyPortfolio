import { ContactBlock } from "@/shared/components/site/ContactBlock.tsx";
import { pageMetadata } from "@/shared/seo/metadata.ts";
import { SITE, SOCIALS } from "@/shared/site.ts";

export const metadata = pageMetadata({
  title: "Contact",
  description: "Get in touch with Jeffrey Adu about AI and software engineering roles, collaborations or Learnly AI.",
  canonical: "/contact/",
});

export default function ContactPage() {
  return (
    <>
      <ContactBlock headingLevel="h1" flush />

      <section aria-labelledby="channels-title" className="container-site mt-20">
        <h2 id="channels-title" className="eyebrow border-t border-line pt-6">
          Channels
        </h2>
        <dl className="mt-2">
          <div className="grid gap-1 border-b border-line py-5 sm:grid-cols-12">
            <dt className="text-sm text-subtle sm:col-span-3">Email</dt>
            <dd className="sm:col-span-9">
              <a className="link text-lg" href={`mailto:${SITE.email}`}>
                {SITE.email}
              </a>
            </dd>
          </div>
          {SOCIALS.map((s) => (
            <div key={s.href} className="grid gap-1 border-b border-line py-5 sm:grid-cols-12">
              <dt className="text-sm text-subtle sm:col-span-3">{s.label}</dt>
              <dd className="sm:col-span-9">
                <a className="link text-lg" href={s.href} rel="me noopener">
                  {s.handle}
                </a>
              </dd>
            </div>
          ))}
          <div className="grid gap-1 border-b border-line py-5 sm:grid-cols-12">
            <dt className="text-sm text-subtle sm:col-span-3">Location</dt>
            <dd className="text-lg text-ink sm:col-span-9">{SITE.location}</dd>
          </div>
        </dl>
      </section>
    </>
  );
}
