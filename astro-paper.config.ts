import { defineAstroPaperConfig } from "./src/types/config";

export const pagesUrl = new URL(process.env.PAGES_BASE_URL || "https://ericzhouyihe.github.io/Astro-blog/");

export default defineAstroPaperConfig({
  site: {
    url: pagesUrl.href,
    title: "一人一口粥",
    description: "eric zhou 的技术笔记，记录编程、算法与工程实践。",
    author: "eric zhou",
    profile: "https://github.com/Ericzhouyihe",
    ogImage: "notes-preview.png",
    lang: "zh-CN",
    timezone: "Asia/Shanghai",
  },
  posts: { perPage: 12, perIndex: 8 },
  features: {
    lightAndDarkMode: true,
    dynamicOgImage: false,
    showArchives: true,
    showBackButton: true,
    editPost: { enabled: false },
    search: "pagefind",
    toc: true,
  },
  socials: [{ name: "github", url: "https://github.com/Ericzhouyihe" }],
});
