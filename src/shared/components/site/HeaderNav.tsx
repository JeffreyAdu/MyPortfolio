"use client";

/**
 * Client parts of the site header: the current-page highlight (the header lives
 * in the root layout and persists across client navigations, so it follows
 * usePathname()) and the mobile menu's progressive enhancement.
 */
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { NAV } from "@/shared/site.ts";

const trim = (p: string) => (p.length > 1 && p.endsWith("/") ? p.slice(0, -1) : p);

/** "/" is current only on the root; any other entry also covers its sub-pages. */
export function isCurrent(pathname: string | null, href: string): boolean {
  if (!pathname) return false;
  const path = trim(pathname);
  const base = trim(href);
  if (base === "/") return path === "/";
  return path === base || path.startsWith(`${base}/`);
}

export function NavLink({ href, className, children }: { href: string; className: string; children: ReactNode }) {
  const pathname = usePathname();
  return (
    <Link href={href} aria-current={isCurrent(pathname, href) ? "page" : undefined} className={className}>
      {children}
    </Link>
  );
}

/** Native disclosure that works without JavaScript; JS adds Escape-to-close, aria-expanded and close-on-navigate. */
export function MobileNav() {
  const pathname = usePathname();
  const menu = useRef<HTMLDetailsElement>(null);
  const summary = useRef<HTMLElement>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && menu.current?.open) {
        menu.current.open = false;
        summary.current?.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  // A full page load used to reset the menu; with client navigation, close it explicitly.
  useEffect(() => {
    if (menu.current) menu.current.open = false;
  }, [pathname]);

  const close = () => {
    if (menu.current) menu.current.open = false;
  };

  return (
    <details ref={menu} className="mobile-nav md:hidden" onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary
        ref={summary}
        className="grid size-10 cursor-pointer list-none place-items-center rounded-full text-ink hover:bg-sunken"
        aria-label="Menu"
        aria-expanded={open}
      >
        <svg className="icon-open" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
          <path d="M4 8h16M4 16h16" strokeLinecap="round"></path>
        </svg>
        <svg className="icon-close" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
          <path d="M6 6l12 12M18 6 6 18" strokeLinecap="round"></path>
        </svg>
      </summary>
      <nav aria-label="Primary" className="absolute inset-x-0 top-16 border-b border-line bg-bg/95 backdrop-blur-md">
        <ul className="container-site flex flex-col py-3">
          {NAV.map((item) => (
            <li key={item.href}>
              <Link
                href={item.href}
                aria-current={isCurrent(pathname, item.href) ? "page" : undefined}
                className="flex items-center justify-between border-b border-line py-4 text-lg text-ink no-underline last:border-0 aria-[current=page]:text-accent-ink"
                onClick={close}
              >
                {item.label}
                <span className="arrow text-subtle" aria-hidden="true">
                  →
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </details>
  );
}
