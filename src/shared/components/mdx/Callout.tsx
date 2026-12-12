import type { ReactNode } from "react";
import "./callout.css";

const LABELS = { note: "Note", decision: "Decision", tradeoff: "Trade-off", warning: "Watch out" } as const;

interface CalloutProps {
  kind?: keyof typeof LABELS;
  title?: string;
  children?: ReactNode;
}

export function Callout({ kind = "note", title, children }: CalloutProps) {
  return (
    <aside className={`callout callout-${kind}`} aria-label={title ?? LABELS[kind]}>
      <p className="callout-label">
        {LABELS[kind]}
        {title && <span> · {title}</span>}
      </p>
      <div className="callout-body">{children}</div>
    </aside>
  );
}
