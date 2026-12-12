"use client";

import { useEffect } from "react";

/**
 * Highlights the section being read in every table of contents on the page.
 * Enhancement only; the TOC works without it. Renders nothing.
 */
export function TocScrollSpy() {
  useEffect(() => {
    const links = new Map<string, HTMLAnchorElement[]>();
    document.querySelectorAll<HTMLAnchorElement>("[data-toc-link]").forEach((a) => {
      const slug = a.dataset.tocLink;
      if (slug) links.set(slug, [...(links.get(slug) ?? []), a]);
    });
    if (!links.size) return;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (!e.isIntersecting) continue;
          links.forEach((as) => as.forEach((a) => a.removeAttribute("aria-current")));
          links.get(e.target.id)?.forEach((a) => a.setAttribute("aria-current", "true"));
        }
      },
      { rootMargin: "-15% 0px -70% 0px" },
    );
    links.forEach((_, id) => {
      const el = document.getElementById(id);
      if (el) observer.observe(el);
    });
    return () => {
      observer.disconnect();
      links.forEach((as) => as.forEach((a) => a.removeAttribute("aria-current")));
    };
  }, []);
  return null;
}
