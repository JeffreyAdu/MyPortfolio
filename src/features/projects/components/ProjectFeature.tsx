import Link from "next/link";
import type { Project } from "@/content/index.ts";
import { projectHref, projectPeriod, STATUS_LABEL } from "@/content/helpers.ts";
import { ProjectArtifact } from "./ProjectArtifact.tsx";

interface ProjectFeatureProps {
  project: Project;
  index: number;
  /** Heading level inside the parent section. */
  headingLevel?: "h2" | "h3";
}

export function ProjectFeature({ project, index, headingLevel: H = "h3" }: ProjectFeatureProps) {
  const { data, cover } = project;
  const href = projectHref(project);
  const live = data.links.find((l) => l.kind === "live");
  const flip = index % 2 === 1;
  const period = projectPeriod(project);
  const headingId = `feature-${project.id}`;

  return (
    <article
      className="feature reveal grid gap-8 py-10 md:grid-cols-12 md:gap-10 md:py-14"
      aria-labelledby={headingId}
    >
      <div className={flip ? "flex flex-col md:col-span-5 md:order-2 md:col-start-8" : "flex flex-col md:col-span-5"}>
        <p className="eyebrow flex items-center gap-3">
          <span className="text-accent-ink">{String(index + 1).padStart(2, "0")}</span>
          <span aria-hidden="true" className="h-px w-8 bg-line-strong"></span>
          {data.organization ?? data.kind}
        </p>

        <H id={headingId} className="mt-5 text-4xl font-semibold tracking-tight text-ink sm:text-5xl">
          <Link href={href} className="no-underline hover:text-accent-ink">
            {data.title}
          </Link>
        </H>

        <p className="mt-5 font-serif text-xl leading-relaxed text-ink">{data.problem ?? data.description}</p>
        {data.problem && <p className="mt-3 text-[0.9375rem] leading-relaxed text-muted">{data.description}</p>}

        <dl className="mt-7 grid grid-cols-2 gap-x-6 gap-y-4 border-t border-line pt-5 text-sm">
          {data.role && (
            <div>
              <dt className="eyebrow">Role</dt>
              <dd className="mt-1 text-ink">{data.role}</dd>
            </div>
          )}
          {period && (
            <div>
              <dt className="eyebrow">Period</dt>
              <dd className="mt-1 text-ink">{period}</dd>
            </div>
          )}
          <div className="col-span-2">
            <dt className="eyebrow">Stack</dt>
            <dd className="mt-2 flex flex-wrap gap-1.5">
              {data.technologies.map((t) => (
                <span key={t} className="token">
                  {t}
                </span>
              ))}
            </dd>
          </div>
        </dl>

        <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3">
          <Link href={href} className="btn btn-primary">
            Read case study<span className="sr-only">: {data.title}</span>
            <span className="arrow" aria-hidden="true">
              →
            </span>
          </Link>
          {live && (
            <a href={live.href} className="link text-sm" rel="noopener">
              {live.label}
              <span className="sr-only">(external site)</span> <span aria-hidden="true">↗</span>
            </a>
          )}
          {data.status && (
            <span className="token">
              <span
                aria-hidden="true"
                className={`size-1.5 rounded-full ${data.status === "live" ? "bg-signal" : "bg-line-strong"}`}
              />
              <span className="sr-only">Status: </span>
              {STATUS_LABEL[data.status]}
            </span>
          )}
        </div>
      </div>

      <div className={flip ? "md:col-span-7 md:order-1 md:col-start-1" : "md:col-span-7"}>
        <ProjectArtifact slug={project.id}>
          {cover && data.coverAlt && (
            <img
              src={cover.src}
              alt={data.coverAlt}
              {...(cover.width ? { width: cover.width } : {})}
              {...(cover.height ? { height: cover.height } : {})}
              loading="lazy"
              decoding="async"
              className="h-full w-full rounded-2xl border border-line object-cover"
            />
          )}
        </ProjectArtifact>
      </div>
    </article>
  );
}
