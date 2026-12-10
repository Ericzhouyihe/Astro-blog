import { defineCollection } from "astro:content";
import { z } from "astro/zod";
import { glob } from "astro/loaders";
import config from "@/config";

export const BLOG_PATH = "src/content/posts";

// YAML dates and quoted ISO dates both occur in Markdown frontmatter. Don't
// coerce null, false, or a missing publication date into an epoch/valid post.
const noteDate = z.preprocess(
  value => (typeof value === "string" ? new Date(value) : value),
  z.date()
);

function normalizeNote(raw: unknown) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return raw;
  const note = raw as Record<string, unknown>;
  // Opt-out flags in Obsidian notes must not get stripped as unknown fields.
  const privateNote =
    (note.private != null && note.private !== false && note.private !== "false") ||
    ("publish" in note && note.publish !== true && note.publish !== "true") ||
    note.published === false;

  return {
    ...note,
    pubDatetime: note.pubDatetime ?? note.published,
    modDatetime: note.modDatetime ?? note.updated,
    draft: privateNote ? true : note.draft,
    featured: note.featured ?? note.pinned,
    ogImage: note.ogImage ?? (note.image || undefined),
    description:
      typeof note.description === "string" && note.description.trim()
        ? note.description.trim()
        : note.title,
  };
}

const posts = defineCollection({
  loader: glob({
    base: `./${BLOG_PATH}`,
    // Only the vault root is a publication directory. Never crawl attachments,
    // templates, Clippings, dot-directories, or Copilot/Obsidian workspaces.
    pattern: "!(.*|_*|Untitled*|未命名*).{md,mdx}",
    // Keep glob's default ID: explicit slug or github-slugger(filename),
    // the same rule used by the old /posts/<slug>/ route.
  }),
  schema: ({ image }) =>
    z.preprocess(
      normalizeNote,
      z.object({
        author: z.string().default(config.site.author),
        pubDatetime: noteDate,
        modDatetime: noteDate.optional().nullable(),
        title: z.string().trim().min(1),
        featured: z.boolean().optional(),
        draft: z.boolean().optional(),
        tags: z.array(z.string()).default([]),
        category: z.string().nullish(),
        ogImage: image().or(z.string()).optional(),
        description: z.string().trim().min(1),
        canonicalURL: z.string().optional(),
        hideEditPost: z.boolean().optional(),
        hideToc: z.boolean().optional(),
        timezone: z.string().optional().transform(tz => tz || undefined),
      })
    ),
});

const pages = defineCollection({
  loader: glob({ pattern: "**/[^_]*.{md,mdx}", base: "./src/content/pages" }),
  schema: z.object({
    title: z.string(),
    description: z.string().optional(),
    ogImage: z.string().optional(),
    canonicalURL: z.string().optional(),
  }),
});

export const collections = { posts, pages };
