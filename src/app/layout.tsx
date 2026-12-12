import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { Footer } from "@/shared/components/site/Footer.tsx";
import { Header } from "@/shared/components/site/Header.tsx";
import { SITE } from "@/shared/site.ts";
import "@/styles/global.css";

export const metadata: Metadata = {
  metadataBase: new URL(SITE.url),
  title: { default: SITE.title, template: `%s — ${SITE.name}` },
  description: SITE.description,
  icons: {
    icon: [
      { url: "/favicon.svg", type: "image/svg+xml" },
      { url: "/favicon-32.png", sizes: "32x32", type: "image/png" },
    ],
    apple: "/apple-touch-icon.png",
  },
  manifest: "/site.webmanifest",
  alternates: { types: { "application/rss+xml": [{ url: "/rss.xml", title: `${SITE.name} — Writing` }] } },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f5f3ee" },
    { media: "(prefers-color-scheme: dark)", color: "#0f1012" },
  ],
};

// Resolve an explicit theme choice before first paint to avoid a flash.
const THEME_SCRIPT = `try{var t=localStorage.getItem("theme");if(t==="light"||t==="dark")document.documentElement.dataset.theme=t}catch(e){}`;

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
        <link rel="preload" href="/fonts/geist-latin-normal.woff2" as="font" type="font/woff2" crossOrigin="" />
        <link rel="sitemap" href="/sitemap-index.xml" />
      </head>
      <body>
        <a href="#main" className="skip-link">
          Skip to content
        </a>
        <Header />
        <main id="main" tabIndex={-1} className="outline-none">
          {children}
        </main>
        <Footer />
      </body>
    </html>
  );
}
