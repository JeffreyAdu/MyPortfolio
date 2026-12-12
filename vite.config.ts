import { defineConfig } from "vite";
import vinext from "vinext";
import { cloudflare } from "@cloudflare/vite-plugin";
import mdx from "@mdx-js/rollup";
import rehypeShiki from "@shikijs/rehype";
import rehypeSlug from "rehype-slug";
import remarkFrontmatter from "remark-frontmatter";
import remarkGfm from "remark-gfm";
import remarkMdxFrontmatter from "remark-mdx-frontmatter";
import type { Plugin } from "vite";

/**
 * @mdx-js/rollup drops the query before matching, so it would also compile `?raw` imports.
 * `enforce: "pre"` compiles MDX before other plugins parse it as JavaScript (needed in dev).
 */
function mdxExceptRaw(plugin: Plugin): Plugin {
  const transform = plugin.transform as (this: unknown, code: string, id: string) => unknown;
  return {
    ...plugin,
    enforce: "pre",
    transform(code, id) {
      if (/[?&]raw(&|$)/.test(id)) return null;
      return transform.call(this, code, id) as ReturnType<Extract<Plugin["transform"], Function>>;
    },
  } as Plugin;
}

export default defineConfig({
  plugins: [
    // Content: front matter is exported as `frontmatter` and validated by src/content/index.ts.
    // Heading ids (github-slugger) and dual-theme Shiki match the previous site's output.
    mdxExceptRaw(mdx({
      remarkPlugins: [remarkFrontmatter, [remarkMdxFrontmatter, { name: "frontmatter" }], remarkGfm],
      rehypePlugins: [rehypeSlug, [rehypeShiki, { themes: { light: "github-light", dark: "github-dark-dimmed" }, defaultColor: false }]],
    }) as Plugin),
    vinext(),
    cloudflare({
      viteEnvironment: {
        name: "rsc",
        childEnvironments: ["ssr"],
      },
    }),
  ],
});
