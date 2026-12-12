import { getProjects } from "@/content/index.ts";
import { ProjectFeature } from "@/features/projects/components/ProjectFeature.tsx";
import { ProjectRow } from "@/features/projects/components/ProjectRow.tsx";
import { pageMetadata } from "@/shared/seo/metadata.ts";

export const metadata = pageMetadata({
  title: "Work",
  description:
    "Case studies of AI and software systems built by Jeffrey Adu: retrieval and ingestion pipelines, agentic workflows, media processing and production apps.",
  canonical: "/work/",
});

export default function WorkPage() {
  const projects = getProjects();
  const featured = projects.filter((p) => p.data.featured);
  const rest = projects.filter((p) => !p.data.featured);

  return (
    <div className="container-site pt-14 md:pt-20">
      <header className="max-w-3xl">
        <p className="eyebrow">Work</p>
        <h1 className="mt-4 text-[clamp(2.4rem,1.6rem+3vw,4rem)] leading-[1.04] font-semibold tracking-[-0.03em] text-ink">
          Case studies in turning complex information into{" "}
          <span className="font-serif font-normal italic">working systems</span>.
        </h1>
        <p className="mt-6 text-lg leading-relaxed text-muted">
          Each project covers the problem, the architecture, the decisions and what changed as a result.
        </p>
      </header>

      <section aria-labelledby="featured-title" className="mt-16">
        <h2 id="featured-title" className="sr-only">
          Featured projects
        </h2>
        <div className="divide-y divide-line border-t border-line">
          {featured.map((project, i) => (
            <ProjectFeature key={project.id} project={project} index={i} />
          ))}
        </div>
      </section>

      {rest.length > 0 && (
        <section aria-labelledby="more-title" className="mt-20">
          <h2 id="more-title" className="eyebrow mb-4">
            More work
          </h2>
          <ul>
            {rest.map((project) => (
              <ProjectRow key={project.id} project={project} />
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
