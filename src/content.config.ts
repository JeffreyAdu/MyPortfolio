import { defineCollection, reference } from "astro:content";
import { glob } from "astro/loaders";
import { z } from "astro/zod";

const link = z.object({
  label: z.string(),
  href: z.url(),
  kind: z.enum(["live", "source", "demo", "video", "docs", "other"]).default("other"),
});

const projects = defineCollection({
  loader: glob({ pattern: "**/*.{md,mdx}", base: "./src/content/projects" }),
  schema: ({ image }) =>
    z
      .object({
        title: z.string(),
        /** One-line positioning used on cards, meta descriptions and OG. */
        description: z.string(),
        /** The problem in a sentence — leads the case study. */
        problem: z.string().optional(),
        /** Omit until verified — unverified facts must never render. */
        role: z.string().optional(),
        organization: z.string().optional(),
        /** Omit until verified. No startDate → no period is shown. */
        startDate: z.coerce.date().optional(),
        /** Omit for ongoing work. */
        endDate: z.coerce.date().optional(),
        kind: z.enum(["product", "client", "employment", "experiment"]).default("product"),
        /** Omit until verified. */
        status: z
          .enum(["live", "in-development", "private-beta", "archived", "internal"])
          .optional(),
        technologies: z.array(z.string()).default([]),
        featured: z.boolean().default(false),
        /** Lower numbers sort first among featured work. */
        order: z.number().default(100),
        cover: image().optional(),
        coverAlt: z.string().optional(),
        video: z
          .object({
            src: z.string(),
            caption: z.string().optional(),
          })
          .optional(),
        links: z.array(link).default([]),
        outcomes: z
          .array(
            z.object({
              value: z.string().optional(),
              label: z.string(),
            }),
          )
          .default([]),
        relatedWriting: z.array(reference("writing")).default([]),
        draft: z.boolean().default(false),
      })
      .refine((p) => !p.cover || !!p.coverAlt, {
        message: "coverAlt is required when a cover image is provided",
        path: ["coverAlt"],
      }),
});

const writing = defineCollection({
  loader: glob({ pattern: "**/*.{md,mdx}", base: "./src/content/writing" }),
  schema: ({ image }) =>
    z
      .object({
        title: z.string(),
        description: z.string(),
        pubDate: z.coerce.date(),
        updatedDate: z.coerce.date().optional(),
        tags: z.array(z.string()).default([]),
        /**
         * jeffreyadu.com is the original source, so this is normally omitted and the
         * page's own URL is canonical. Set only if an article originated elsewhere.
         */
        canonicalUrl: z.url().optional(),
        draft: z.boolean().default(false),
        /** Show a non-linked "in progress" teaser for a draft in production listings. */
        announce: z.boolean().default(false),
        cover: image().optional(),
        coverAlt: z.string().optional(),
        /** Overrides the cover as the social card image. */
        ogImage: image().optional(),
        relatedProjects: z.array(reference("projects")).default([]),
        toc: z.boolean().default(true),
        /** Where this piece has been syndicated (Medium, DEV, LinkedIn…). Rendered as "Also on". */
        syndication: z
          .array(
            z.object({
              platform: z.enum(["medium", "devto", "linkedin", "hashnode", "other"]),
              url: z.url(),
            }),
          )
          .default([]),
      })
      .refine((p) => !p.cover || !!p.coverAlt, {
        message: "coverAlt is required when a cover image is provided",
        path: ["coverAlt"],
      }),
});

/**
 * Knowledge for Jeffrey AI (Inside Jeffrey's Studio). Never rendered as pages;
 * compiled into the studio Worker's prompt by scripts/studio/build-corpus.ts.
 * Entries without approvedBy are drafts and are ignored by the corpus builder.
 */
const studio = defineCollection({
  loader: glob({ pattern: "**/[^_]*.md", base: "./src/content/studio" }),
  schema: z.object({
    title: z.string(),
    kind: z.enum(["fact", "faq", "persona", "boundary"]),
    approvedBy: z.string().optional(),
    approvedOn: z.coerce.date().optional(),
    related: z.array(z.string()).default([]),
  }),
});

export const collections = { projects, writing, studio };
