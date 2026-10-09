# jeffreyadu.com

Source for [jeffreyadu.com](https://jeffreyadu.com): Jeffrey Adu's engineering portfolio, case studies and long-form writing.

Static-first [Astro](https://astro.build) site with TypeScript, Tailwind CSS v4, MDX content collections and a single React island (Ask Jeffrey).

## Develop

Requires Node ≥ 22.12 and Yarn 4 (via Corepack).

```sh
corepack enable
yarn install
yarn dev       # http://localhost:4321 — drafts are visible in dev
yarn build     # astro check + static build to dist/
yarn preview   # serve dist/
```

## Structure

```
src/
  content.config.ts        Collection schemas (projects, writing)
  content/projects/*.mdx   Case studies
  content/writing/*.mdx    Articles (draft: true → dev only)
  site.config.ts           Identity, nav, socials
  data/profile.ts          Experience, education, capabilities, skills
  styles/global.css        Design tokens (light/dark), base, components, motion
  styles/prose.css         Long-form typography
  layouts/                 BaseLayout, ArticleLayout
  components/
    site/                  Header, footer, theme toggle, section headers
    home/                  Homepage sections
    work/ writing/         Listing + detail building blocks
    artifacts/             SVG/CSS technical artifacts (hero system, project visuals)
    mdx/                   Flow, Figure, Callout, Table — usable inside MDX
    ask-jeffrey/           Session contract, preview session, avatar, React island
    seo/                   SEO head + JSON-LD
  pages/                   Routes, RSS, robots.txt, generated OG/favicons
public/
  files/                   Résumé
  media/                   Project demo videos
```

## Writing content

**Article:** add `src/content/writing/<slug>.mdx`. Front matter is validated by `content.config.ts`: `title`, `description`, `pubDate`, optional `updatedDate`, `tags`, `canonicalUrl` (omit — this site is the original), `draft`, `announce`, `cover`/`coverAlt`, `ogImage`, `relatedProjects`, `toc` and `syndication` (Medium/DEV/LinkedIn URLs, shown as "Also published on").

**Project:** add `src/content/projects/<slug>.mdx` with `title`, `description`, `problem`, `role`, dates, `status`, `technologies`, `featured`/`order`, `cover`/`coverAlt`, `video`, `links`, `outcomes` and `relatedWriting`.

MDX components: `import { Flow, Figure, Callout } from "@/components/mdx";`

## Ask Jeffrey

`components/ask-jeffrey/types.ts` defines `AskJeffreySession`. The page only talks to that interface. `preview-session.ts` is a text-only stand-in that searches site content and cites it. A realtime LiveKit session can implement the same interface. `Avatar.tsx` is a placeholder with a `state` prop, ready to be swapped for a Rive character.
