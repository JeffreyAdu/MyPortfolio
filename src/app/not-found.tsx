import Link from "next/link";
import { pageMetadata } from "@/shared/seo/metadata.ts";

// Same tags as the old 404.html, including its canonical and "noindex, follow".
export const metadata = pageMetadata({ title: "Page not found", canonical: "/404/", noindex: true });

export default function NotFound() {
  return (
    <div className="container-site flex min-h-[60vh] flex-col justify-center py-24">
      <p className="font-mono text-sm text-accent-ink">404 · route not found</p>
      <h1 className="mt-4 text-5xl font-semibold tracking-tight text-ink">
        This page isn&apos;t in the <span className="font-serif font-normal italic">index</span>.
      </h1>
      <p className="mt-5 max-w-lg text-lg text-muted">It may have moved during the redesign.</p>
      <div className="mt-8 flex flex-wrap gap-3">
        <Link href="/" className="btn btn-primary">
          Home
        </Link>
        <Link href="/work/" className="btn btn-secondary">
          Work
        </Link>
        <Link href="/writing/" className="btn btn-secondary">
          Writing
        </Link>
      </div>
    </div>
  );
}
