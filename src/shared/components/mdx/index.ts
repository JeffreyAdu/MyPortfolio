import { Callout } from "./Callout.tsx";
import { Figure } from "./Figure.tsx";
import { Flow } from "./Flow.tsx";
import { Table } from "./Table.tsx";

/**
 * Components passed to `<entry.Content components={mdxComponents} />`.
 * The capitalised names are used directly in MDX; `table` maps markdown tables
 * onto the scrollable wrapper, as the previous site did.
 */
export const mdxComponents = { Callout, Figure, Flow, Table, table: Table };

export { Callout, Figure, Flow, Table };
