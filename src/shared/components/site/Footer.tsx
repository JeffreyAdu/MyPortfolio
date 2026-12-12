import Link from "next/link";
import { NAV, SITE, SOCIALS } from "@/shared/site.ts";

export function Footer() {
  const year = new Date().getFullYear();
  return (
    <footer className="mt-32 border-t border-line">
      <div className="container-site grid gap-12 py-14 md:grid-cols-12">
        <div className="md:col-span-5">
          <p className="font-serif text-2xl leading-snug tracking-tight text-ink italic">Building systems that make complex information usable.</p>
          <p className="mt-4 text-sm text-muted">
            {SITE.location} ·{" "}
            <a className="link" href={`mailto:${SITE.email}`}>
              {SITE.email}
            </a>
          </p>
        </div>

        <nav aria-label="Footer" className="md:col-span-3 md:col-start-7">
          <h2 className="eyebrow">Site</h2>
          <ul className="mt-4 space-y-2 text-sm">
            <li>
              <Link className="text-muted no-underline hover:text-ink" href="/">
                Home
              </Link>
            </li>
            {NAV.map((item) => (
              <li key={item.href}>
                <Link className="text-muted no-underline hover:text-ink" href={item.href}>
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <div className="md:col-span-3">
          <h2 className="eyebrow">Elsewhere</h2>
          <ul className="mt-4 space-y-2 text-sm">
            {SOCIALS.map((s) => (
              <li key={s.href}>
                <a className="text-muted no-underline hover:text-ink" href={s.href} rel="me noopener">
                  {s.label}
                </a>
              </li>
            ))}
            <li>
              <a className="text-muted no-underline hover:text-ink" href={SITE.resume}>
                Résumé (PDF)
              </a>
            </li>
            <li>
              <a className="text-muted no-underline hover:text-ink" href="/rss.xml">
                RSS feed
              </a>
            </li>
          </ul>
        </div>
      </div>

      <div className="container-site flex flex-col gap-2 border-t border-line py-6 text-xs text-subtle sm:flex-row sm:justify-between">
        <p>
          © {year} {SITE.name}
        </p>
        <p className="font-mono">Static-first · Built with Vinext</p>
      </div>
    </footer>
  );
}
