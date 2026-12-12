import Link from "next/link";

export interface SectionHeaderProps {
  index?: string;
  label: string;
  title: string;
  id: string;
  link?: { href: string; label: string };
  as?: "h1" | "h2";
}

export function SectionHeader({ index, label, title, id, link, as: Tag = "h2" }: SectionHeaderProps) {
  return (
    <div className="mb-10 grid gap-4 border-t border-line pt-6 md:mb-14 md:grid-cols-12 md:gap-8">
      <p className="eyebrow md:col-span-3">
        {index && <span className="text-accent-ink">{index}</span>}
        {index && <span aria-hidden="true"> / </span>}
        {label}
      </p>
      <div className="flex flex-col gap-4 md:col-span-9 md:flex-row md:items-end md:justify-between">
        <Tag id={id} className="max-w-2xl text-3xl font-semibold tracking-tight text-ink sm:text-4xl">
          {title}
        </Tag>
        {link && (
          <Link href={link.href} className="shrink-0 text-sm font-medium text-ink no-underline hover:text-accent-ink">
            {link.label}{" "}
            <span className="arrow" aria-hidden="true">
              →
            </span>
          </Link>
        )}
      </div>
    </div>
  );
}
