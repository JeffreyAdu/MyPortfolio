import Table from "./Table.astro";

/** Element overrides passed to `<Content components={…} />` for MDX entries. */
export const mdxComponents = { table: Table };

export { default as Callout } from "./Callout.astro";
export { default as Figure } from "./Figure.astro";
export { default as Flow } from "./Flow.astro";
