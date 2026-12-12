import { SITE, SOCIALS } from "@/shared/site.ts";

/** schema.org Person — the anchor entity referenced by every other node. */
export const personId = `${SITE.url}/#person`;
export const websiteId = `${SITE.url}/#website`;

export function personSchema() {
  return {
    "@type": "Person",
    "@id": personId,
    name: SITE.name,
    url: SITE.url,
    email: `mailto:${SITE.email}`,
    jobTitle: "AI & Software Engineer",
    description: SITE.description,
    image: `${SITE.url}/og/default.png`,
    address: { "@type": "PostalAddress", addressLocality: "Ottawa", addressCountry: "CA" },
    alumniOf: [
      { "@type": "CollegeOrUniversity", name: "Algonquin College" },
      { "@type": "CollegeOrUniversity", name: "University of Portsmouth" },
    ],
    sameAs: SOCIALS.filter((s) => s.label !== "YouTube").map((s) => s.href),
    knowsAbout: [
      "Artificial intelligence",
      "Retrieval-augmented generation",
      "Agentic systems",
      "Software engineering",
      "Distributed task processing",
    ],
  };
}

export function websiteSchema() {
  return {
    "@type": "WebSite",
    "@id": websiteId,
    url: SITE.url,
    name: SITE.name,
    description: SITE.description,
    inLanguage: "en",
    publisher: { "@id": personId },
  };
}

export const graph = (...nodes: Record<string, unknown>[]) => ({
  "@context": "https://schema.org",
  "@graph": nodes,
});
