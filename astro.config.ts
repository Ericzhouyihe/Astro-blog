import { defineConfig, envField, svgoOptimizer } from "astro/config";
import tailwindcss from "@tailwindcss/vite";
import mdx from "@astrojs/mdx";
import sitemap from "@astrojs/sitemap";
import { rehypeHeadingIds, unified } from "@astrojs/markdown-remark";
import rehypeCallouts from "rehype-callouts";
import rehypeKatex from "rehype-katex";
import remarkMath from "remark-math";
import {
  transformerNotationDiff,
  transformerNotationHighlight,
  transformerNotationWordHighlight,
} from "@shikijs/transformers";
import { transformerFileName } from "./src/utils/transformers/fileName";
import { rehypeTableWrapper } from "./src/utils/rehypeTableWrapper";
import { rehypeInlineToc } from "./src/utils/rehypeInlineToc";
import { remarkPostLinks } from "./src/plugins/remark-post-links.mjs";
import { remarkMermaid } from "./src/plugins/remark-mermaid.mjs";
import { pagesUrl } from "./astro-paper.config";

const base = pagesUrl.pathname.replace(/\/+$/, "") || "/";

export default defineConfig({
  site: pagesUrl.origin,
  base,
  trailingSlash: "always",
  integrations: [mdx(), sitemap()],
  i18n: {
    locales: ["zh-CN"],
    defaultLocale: "zh-CN",
    routing: { prefixDefaultLocale: false },
  },
  markdown: {
    processor: unified({
      remarkPlugins: [remarkMath, [remarkPostLinks, { base }], remarkMermaid],
      rehypePlugins: [rehypeHeadingIds, rehypeInlineToc, rehypeCallouts, rehypeTableWrapper, [rehypeKatex, { strict: false, throwOnError: false }]],
    }),
    syntaxHighlight: { type: "shiki", excludeLangs: ["math"] },
    shikiConfig: {
      themes: { light: "min-light", dark: "night-owl" },
      langAlias: { env: "dotenv", PowerShell: "powershell" },
      defaultColor: false,
      wrap: false,
      transformers: [
        transformerFileName({ style: "v2", hideDot: false }),
        transformerNotationHighlight(),
        transformerNotationWordHighlight(),
        transformerNotationDiff({ matchAlgorithm: "v3" }),
      ],
    },
  },
  vite: { plugins: [tailwindcss()] },
  env: {
    schema: {
      PUBLIC_GOOGLE_SITE_VERIFICATION: envField.string({ access: "public", context: "client", optional: true }),
    },
  },
  experimental: { svgOptimizer: svgoOptimizer() },
});
