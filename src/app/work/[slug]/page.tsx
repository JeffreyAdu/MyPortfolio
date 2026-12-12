import Link from "next/link";
import { notFound } from "next/navigation";
import { getArticle, getProjects, type Article, type Project } from "@/content/index.ts";
import { projectHref, projectPeriod, STATUS_LABEL } from "@/content/helpers.ts";
import { ArticleRow } from "@/features/articles/components/ArticleRow.tsx";
import { ProjectArtifact } from "@/features/projects/components/ProjectArtifact.tsx";
import { JsonLd } from "@/shared/components/JsonLd.tsx";
import { mdxComponents } from "@/shared/components/mdx/index.ts";
import { pageMetadata } from "@/shared/seo/metadata.ts";
import { graph, personId } from "@/shared/seo/schema.ts";
import { SITE } from "@/shared/site.ts";

type Params = { params: Promise<{ slug: string }> };

export function generateStaticParams() {
  return getProjects().map((project) => ({ slug: project.id }));
}

/** The project plus its neighbours in the /work/ order, for the prev/next nav. */
function findProject(slug: string): { project: Project; prev: Project | undefined; next: Project | undefined } | undefined {
  const projects = getProjects();
  const i = projects.findIndex((p) => p.id === slug);
  const project = projects[i];
  if (!project) return undefined;
  return { project, prev: projects[i - 1], next: projects[i + 1] };
}

export async function generateMetadata({ params }: Params) {
  const { slug } = await params;
  const found = findProject(slug);
  if (!found) notFound();
  const { project } = found;
  return pageMetadata({
    title: project.data.title,
    description: project.data.description,
    ...(project.cover ? { image: `/og/work/${project.id}.jpg`, imageAlt: project.data.coverAlt } : {}),
    canonical: projectHref(project),
  });
}

function projectJsonLd(project: Project) {
  const { data } = project;
  const url = new URL(projectHref(project), SITE.url).href;
  const live = data.links.find((l) => l.kind === "live");
  return graph(
    {
      "@type": "CreativeWork",
      "@id": `${url}#project`,
      name: data.title,
      description: data.description,
      url,
      author: { "@id": personId },
      ...(data.startDate && { dateCreated: data.startDate.toISOString() }),
      keywords: data.technologies.join(", "),
      ...(live && { sameAs: live.href }),
    },
    {
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Work", item: `${SITE.url}/work/` },
        { "@type": "ListItem", position: 2, name: data.title, item: url },
      ],
    },
  );
}

export default async function ProjectPage({ params }: Params) {
  const { slug } = await params;
  const found = findProject(slug);
  if (!found) notFound();
  const { project, prev, next } = found;
  const { data, cover, Content } = project;

  const related = data.relatedWriting.map((id) => getArticle(id)).filter((a): a is Article => a !== undefined);
  const period = projectPeriod(project);

  return (
    <>
      <JsonLd data={projectJsonLd(project)} />

      <article className="container-site pt-10 md:pt-16" aria-labelledby="project-title">
        <nav aria-label="Breadcrumb" className="eyebrow">
          <ol className="flex gap-2">
            <li>
              <Link href="/work/" className="no-underline hover:text-ink">
                Work
              </Link>
            </li>
            <li aria-hidden="true">/</li>
            <li>
              <span aria-current="page" className="text-muted">
                {data.title}
              </span>
            </li>
          </ol>
        </nav>

        <header className="mt-8 grid gap-10 md:grid-cols-12 md:gap-8">
          <div className="md:col-span-8">
            <h1
              id="project-title"
              className="text-[clamp(2.6rem,1.6rem+4vw,5rem)] leading-[1] font-semibold tracking-[-0.035em] text-ink"
            >
              {data.title}
            </h1>
            <p className="mt-6 max-w-2xl font-serif text-2xl leading-snug text-ink">{data.description}</p>
            {data.links.length > 0 && (
              <ul className="mt-8 flex flex-wrap gap-3">
                {data.links.map((l, i) => (
                  <li key={l.href}>
                    <a href={l.href} className={`btn ${i === 0 ? "btn-primary" : "btn-secondary"}`} rel="noopener">
                      {l.label}
                      <span className="sr-only">(external site)</span>
                      <span aria-hidden="true">↗</span>
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <dl className="grid grid-cols-2 content-start gap-x-6 gap-y-5 border-t border-line pt-5 text-sm md:col-span-4 md:border-t-0 md:border-l md:pt-0 md:pl-8">
            {data.role && (
              <div className="col-span-2">
                <dt className="eyebrow">Role</dt>
                <dd className="mt-1 text-ink">{data.role}</dd>
              </div>
            )}
            {data.organization && (
              <div className="col-span-2">
                <dt className="eyebrow">Organisation</dt>
                <dd className="mt-1 text-ink">{data.organization}</dd>
              </div>
            )}
            {period && (
              <div>
                <dt className="eyebrow">Period</dt>
                <dd className="mt-1 text-ink">{period}</dd>
              </div>
            )}
            {data.status && (
              <div>
                <dt className="eyebrow">Status</dt>
                <dd className="mt-1 text-ink">{STATUS_LABEL[data.status]}</dd>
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
        </header>

        {/* Lead media: demo video → cover image → project artifact */}
        <div className="mt-14">
          {data.video ? (
            <figure>
              <video
                src={`${data.video.src}#t=1`}
                controls
                muted
                playsInline
                preload="metadata"
                className="w-full rounded-2xl border border-line bg-sunken"
                aria-label={data.video.caption ?? `${data.title} demo video`}
              />
              {data.video.caption && <figcaption className="mt-3 text-sm text-subtle">{data.video.caption}</figcaption>}
            </figure>
          ) : cover && data.coverAlt ? (
            <img
              src={cover.src}
              alt={data.coverAlt}
              {...(cover.width ? { width: cover.width } : {})}
              {...(cover.height ? { height: cover.height } : {})}
              loading="eager"
              decoding="async"
              className="w-full rounded-2xl border border-line"
            />
          ) : (
            <ProjectArtifact slug={project.id} />
          )}
        </div>

        <div className="mt-16 grid gap-12 md:grid-cols-12 md:gap-8">
          <aside className="md:col-span-4 lg:col-span-3" aria-label="Summary">
            <div className="md:sticky md:top-24 space-y-8">
              {data.problem && (
                <div>
                  <h2 className="eyebrow">Problem</h2>
                  <p className="mt-2 font-serif text-lg leading-snug text-ink">{data.problem}</p>
                </div>
              )}
              {data.outcomes.length > 0 && (
                <div>
                  <h2 className="eyebrow">Outcomes</h2>
                  <ul className="mt-3 space-y-3">
                    {data.outcomes.map((o, i) => (
                      <li key={i} className="border-l-2 border-accent pl-3 text-sm leading-relaxed text-ink">
                        {o.value && <span className="block text-2xl font-semibold tracking-tight">{o.value}</span>}
                        {o.label}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </aside>

          <div className="prose min-w-0 md:col-span-8 lg:col-span-8 lg:col-start-5">
            <Content components={mdxComponents} />
          </div>
        </div>

        {related.length > 0 && (
          <section aria-labelledby="related-title" className="mt-24">
            <h2 id="related-title" className="eyebrow mb-2">
              Related writing
            </h2>
            <ul>
              {related.map((a) => (
                <ArticleRow key={a.id} article={a} />
              ))}
            </ul>
          </section>
        )}

        <nav aria-label="More projects" className="mt-24 grid gap-4 border-t border-line pt-8 sm:grid-cols-2">
          {prev ? (
            <Link href={projectHref(prev)} className="group no-underline">
              <span className="eyebrow">← Previous</span>
              <span className="mt-2 block text-xl font-semibold text-ink group-hover:text-accent-ink">
                {prev.data.title}
              </span>
            </Link>
          ) : (
            <span />
          )}
          {next && (
            <Link href={projectHref(next)} className="group no-underline sm:text-right">
              <span className="eyebrow">Next →</span>
              <span className="mt-2 block text-xl font-semibold text-ink group-hover:text-accent-ink">
                {next.data.title}
              </span>
            </Link>
          )}
        </nav>
      </article>
    </>
  );
}
