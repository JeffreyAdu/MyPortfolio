import type { ComponentPropsWithoutRef } from "react";

/**
 * Mapped to markdown `table` elements. Keeps native table semantics while
 * letting wide tables scroll horizontally (and be keyboard-scrollable).
 */
export function Table(props: ComponentPropsWithoutRef<"table">) {
  return (
    <div className="table-scroll" role="region" aria-label="Table" tabIndex={0}>
      <table {...props} />
    </div>
  );
}
