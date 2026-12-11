// @ts-check
import { defineConfig, fontProviders } from "astro/config";
import mdx from "@astrojs/mdx";
import react from "@astrojs/react";
import sitemap from "@astrojs/sitemap";
import tailwindcss from "@tailwindcss/vite";

/**
 * Inside Jeffrey's Studio dev lab. The route exists only under `astro dev`:
 * production builds never see it (docs/studio/IMPLEMENTATION_ROADMAP.md, M1).
 * @type {import("astro").AstroIntegration}
 */
const studioLab = {
  name: "studio-lab",
  hooks: {
    "astro:config:setup": ({ command, injectRoute }) => {
      if (command === "dev") injectRoute({ pattern: "/studio-lab", entrypoint: "./src/studio/lab/StudioLab.astro" });
    },
  },
};

export default defineConfig({
  site: "https://jeffreyadu.com",
  trailingSlash: "always",
  build: { format: "directory" },

  integrations: [
    mdx(),
    // React is only used for interactive islands (Ask Jeffrey). Static pages ship no React.
    react(),
    sitemap({
      filter: (page) => !page.includes("/404"),
    }),
    studioLab,
  ],

  markdown: {
    shikiConfig: {
      themes: { light: "github-light", dark: "github-dark-dimmed" },
      defaultColor: false,
      wrap: false,
    },
  },

  fonts: [
    {
      provider: fontProviders.google(),
      name: "Geist",
      cssVariable: "--font-geist",
      weights: ["300 700"],
      fallbacks: ["ui-sans-serif", "system-ui", "sans-serif"],
    },
    {
      provider: fontProviders.google(),
      name: "Geist Mono",
      cssVariable: "--font-geist-mono",
      weights: ["400 600"],
      fallbacks: ["ui-monospace", "SFMono-Regular", "monospace"],
    },
    {
      provider: fontProviders.google(),
      name: "Newsreader",
      cssVariable: "--font-newsreader",
      weights: ["300 600"],
      styles: ["normal", "italic"],
      fallbacks: ["Georgia", "serif"],
    },
  ],

  vite: {
    plugins: [tailwindcss()],
  },
});
