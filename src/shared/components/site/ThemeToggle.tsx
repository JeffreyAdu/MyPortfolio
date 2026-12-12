"use client";

/**
 * Toggles an explicit light/dark override on <html data-theme>, stored in
 * localStorage "theme". With no stored preference the site follows the OS
 * setting (see the root layout's pre-paint script). Without JS the button stays
 * hidden and the OS theme applies.
 */
import { useEffect, useState } from "react";

type Theme = "light" | "dark";
const DARK_QUERY = "(prefers-color-scheme: dark)";

function resolvedTheme(): Theme {
  const explicit = document.documentElement.dataset.theme;
  if (explicit === "light" || explicit === "dark") return explicit;
  return window.matchMedia(DARK_QUERY).matches ? "dark" : "light";
}

function publish(theme: Theme) {
  document.documentElement.dataset.themeResolved = theme;
}

export function ThemeToggle() {
  // null until mounted: the server render (and no-JS) keeps the button hidden.
  const [current, setCurrent] = useState<Theme | null>(null);

  useEffect(() => {
    const media = window.matchMedia(DARK_QUERY);
    const sync = () => {
      const theme = resolvedTheme();
      publish(theme);
      setCurrent(theme);
    };
    media.addEventListener("change", sync);
    sync();
    return () => media.removeEventListener("change", sync);
  }, []);

  const toggle = () => {
    const next: Theme = resolvedTheme() === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    try {
      localStorage.setItem("theme", next);
    } catch {
      /* storage unavailable — the choice lasts for this page only */
    }
    publish(next);
    setCurrent(next);
  };

  return (
    <button
      type="button"
      className={`theme-toggle ${current ? "inline-flex" : "hidden"} size-10 items-center justify-center rounded-full text-muted transition-colors hover:bg-sunken hover:text-ink`}
      data-theme-toggle=""
      aria-label={current ? `Switch to ${current === "dark" ? "light" : "dark"} theme` : "Switch colour theme"}
      onClick={toggle}
    >
      {current === "dark" ? (
        <svg className="icon-moon" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
          <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z" strokeLinejoin="round"></path>
        </svg>
      ) : (
        <svg className="icon-sun" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
          <circle cx="12" cy="12" r="4"></circle>
          <path
            d="M12 2.5v2.2M12 19.3v2.2M4.6 4.6l1.6 1.6M17.8 17.8l1.6 1.6M2.5 12h2.2M19.3 12h2.2M4.6 19.4l1.6-1.6M17.8 6.2l1.6-1.6"
            strokeLinecap="round"
          ></path>
        </svg>
      )}
    </button>
  );
}
