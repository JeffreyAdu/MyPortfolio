import Link from "next/link";
import type { Project } from "@/content/index.ts";
import { projectHref, projectPeriod, STATUS_LABEL } from "@/content/helpers.ts";

interface ProjectRowProps {
  project: Project;
}

export function ProjectRow({ project }: ProjectRowProps) {
  const { data } = project;
  const period = projectPeriod(project);

  return (
    <li className="group relative grid gap-3 border-t border-line py-6 md:grid-cols-12 md:gap-8">
      <p className="font-mono text-xs text-subtle md:col-span-2 md:pt-1.5">{period}</p>
      <div className="md:col-span-5">
        <h3 className="text-xl font-semibold tracking-tight text-ink">
          <Link
            href={projectHref(project)}
            className="no-underline after:absolute after:inset-0 group-hover:text-accent-ink"
          >
            {data.title}
          </Link>
        </h3>
        <p className="mt-1.5 text-[0.9375rem] leading-relaxed text-muted">{data.description}</p>
      </div>
      <div className="flex flex-wrap content-start gap-1.5 md:col-span-3">
        {data.technologies.slice(0, 4).map((t) => (
          <span key={t} className="token">
            {t}
          </span>
        ))}
      </div>
      <p className="text-sm whitespace-nowrap text-subtle md:col-span-2 md:pt-1 md:text-right">
        {data.status && (
          <>
            <span className="sr-only">Status: </span>
            {STATUS_LABEL[data.status]}
          </>
        )}
      </p>
    </li>
  );
}
