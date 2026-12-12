import Link from "next/link";
import { NAV } from "@/shared/site.ts";
import { MobileNav, NavLink } from "./HeaderNav.tsx";
import { ThemeToggle } from "./ThemeToggle.tsx";
import "./header.css";

export function Header() {
  return (
    <header className="site-header sticky top-0 z-40 border-b border-transparent">
      <div className="container-site flex h-16 items-center justify-between gap-6">
        <Link href="/" className="group flex items-center gap-3 rounded-md text-ink no-underline" aria-label="Jeffrey Adu — home">
          <span
            className="grid size-8 place-items-center rounded-lg bg-ink font-mono text-[0.6875rem] font-semibold tracking-tight text-bg transition-transform duration-300 group-hover:-rotate-6"
            aria-hidden="true"
          >
            JA
          </span>
          <span className="text-[0.9375rem] font-semibold tracking-tight">Jeffrey Adu</span>
        </Link>

        <nav aria-label="Primary" className="hidden md:block">
          <ul className="flex items-center gap-1">
            {NAV.map((item) => (
              <li key={item.href}>
                <NavLink
                  href={item.href}
                  className="nav-link rounded-full px-3.5 py-2 text-sm text-muted no-underline transition-colors hover:text-ink aria-[current=page]:text-ink"
                >
                  {item.label}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>

        <div className="flex items-center gap-1">
          <ThemeToggle />
          <MobileNav />
        </div>
      </div>
    </header>
  );
}
