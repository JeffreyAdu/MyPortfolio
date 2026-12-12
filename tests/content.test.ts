import { describe, expect, it } from "vitest";
import { ContentError, checkReferences, parseArticle, parseProject, parseStudioKnowledge } from "@/shared/contracts/content.ts";
import { readContent } from "../scripts/content-files.ts";

describe("content schema", () => {
  it("applies the Astro-era defaults", () => {
    const p = parseProject("x", { title: "T", description: "D" });
    expect(p).toMatchObject({ kind: "product", featured: false, order: 100, technologies: [], links: [], outcomes: [], relatedWriting: [], draft: false });
    const a = parseArticle("x", { title: "T", description: "D", pubDate: "2026-01-02" });
    expect(a).toMatchObject({ draft: false, announce: false, toc: true, tags: [], syndication: [] });
    expect(a.pubDate.toISOString()).toBe("2026-01-02T00:00:00.000Z");
  });

  it("rejects bad front matter", () => {
    expect(() => parseProject("x", { title: "T", description: "D", cover: "a.png" })).toThrow(/coverAlt is required/);
    expect(() => parseProject("x", { title: "T", description: "D", status: "shipped" })).toThrow(ContentError);
    expect(() => parseProject("x", { title: "T", description: "D", links: [{ label: "l", href: "not a url" }] })).toThrow(/absolute URL/);
    expect(() => parseProject("x", { title: "T", description: "D", typo: 1 })).toThrow(/unknown field/);
    expect(() => parseArticle("x", { title: "T", description: "D" })).toThrow(/pubDate is required/);
  });

  it("keeps studio drafts unapproved", () => {
    expect(parseStudioKnowledge("x", { title: "T", kind: "fact" }).approvedBy).toBeUndefined();
  });

  it("checks cross-collection references", () => {
    const p = { id: "p", data: parseProject("p", { title: "T", description: "D", relatedWriting: ["missing"] }) };
    expect(() => checkReferences([p], [])).toThrow(/relatedWriting "missing"/);
  });

  it("validates every real content file and preserves ids", () => {
    const { projects, articles } = readContent();
    expect(projects.map((p) => p.id)).toEqual(["clauseguard", "drivemate", "jarvis", "learnly-ai", "magnet-logger", "maze-solver", "podcast-flow"]);
    expect(articles.map((a) => a.id)).toEqual(["learnly-ingestion-retrieval-pipeline", "rebuilding-jeffreyadu-com"]);
    expect(articles.every((a) => a.data.draft)).toBe(true);
  });
});
