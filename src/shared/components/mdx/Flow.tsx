import type { CSSProperties } from "react";
import "./flow.css";

/**
 * A system/pipeline diagram drawn in HTML + CSS.
 * It *is* an ordered list, so the diagram and its text equivalent are the
 * same element — screen readers get "list, 5 items" with every step's detail.
 *
 * <Flow title="Ingestion" steps={[{ label: "Upload", detail: "PDF, slides" }, …]} />
 */
interface Step {
  label: string;
  detail?: string;
  /** Highlights a step as the focus of the surrounding text. */
  active?: boolean;
}

interface FlowProps {
  title: string;
  steps: Step[];
  caption?: string;
  /** Animate a signal travelling through the pipeline (respects reduced motion). */
  animate?: boolean;
}

export function Flow({ title, steps, caption, animate = true }: FlowProps) {
  return (
    <figure className="flow" {...(animate ? { "data-animate": "" } : {})}>
      <p className="flow-title eyebrow" aria-hidden="true">
        {title}
      </p>
      <ol className="flow-steps" aria-label={title}>
        {steps.map((step, i) => (
          <li
            key={i}
            className={step.active ? "flow-step is-active" : "flow-step"}
            style={{ "--i": i } as CSSProperties}
          >
            <span className="flow-index" aria-hidden="true">
              {String(i + 1).padStart(2, "0")}
            </span>
            <span className="flow-label">{step.label}</span>
            {step.detail && <span className="flow-detail">{step.detail}</span>}
          </li>
        ))}
      </ol>
      {caption && <figcaption>{caption}</figcaption>}
    </figure>
  );
}
