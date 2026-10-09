import { articleHref, getArticles, getProjects, projectHref } from "@/lib/content";
import type { KnowledgeDoc } from "./types";

/** The index is serialised into the page, so keep each body excerpt small. */
const excerpt = (body: string | undefined) =>
  body?.replace(/\{\/\*[\s\S]*?\*\/\}/g, "").slice(0, 1200);

/**
 * Builds the public knowledge base from content collections at build time.
 * The realtime assistant will use a richer, chunked index of the same sources.
 */
export async function buildKnowledge(): Promise<KnowledgeDoc[]> {
  const [projects, articles] = await Promise.all([getProjects(), getArticles()]);

  const projectDocs: KnowledgeDoc[] = projects.map((p) => ({
    id: `project:${p.id}`,
    kind: "project",
    title: p.data.title,
    href: projectHref(p),
    summary: p.data.description,
    ...(p.data.role && { meta: p.data.role }),
    text: [
      p.data.title,
      p.data.description,
      p.data.problem,
      p.data.role,
      ...p.data.technologies,
      excerpt(p.body),
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase(),
  }));

  const articleDocs: KnowledgeDoc[] = articles
    .filter((a) => !a.data.draft)
    .map((a) => ({
      id: `writing:${a.id}`,
      kind: "writing",
      title: a.data.title,
      href: articleHref(a),
      summary: a.data.description,
      meta: "Article",
      text: [a.data.title, a.data.description, ...a.data.tags, excerpt(a.body)]
        .filter(Boolean)
        .join(" ")
        .toLowerCase(),
    }));

  const pages: KnowledgeDoc[] = [
    {
      id: "page:about",
      kind: "page",
      title: "About Jeffrey",
      href: "/about/",
      summary: "Background, experience, education and how Jeffrey works.",
      text: "about background experience education algonquin portsmouth petroleum engineering founder career resume skills ottawa",
    },
    {
      id: "page:contact",
      kind: "page",
      title: "Contact",
      href: "/contact/",
      summary: "Email, LinkedIn, GitHub and résumé.",
      text: "contact email hire hiring role job opportunity collaborate collaboration resume linkedin github available",
    },
  ];

  return [...projectDocs, ...articleDocs, ...pages];
}
