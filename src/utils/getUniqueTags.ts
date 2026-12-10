import type { CollectionEntry } from "astro:content";
import config from "@/config";
import { postFilter } from "./postFilter";
import { slugifyStr } from "./slugify";

type Post = CollectionEntry<"posts">;
type TagGroup = { tag: string; tagName: string; posts: Post[] };

/** Group eligible posts by their existing tag URLs, keeping the first label for display. */
export function getUniqueTags(posts: Post[]) {
  const groups = new Map<string, TagGroup>();
  for (const post of posts.filter(postFilter)) {
    const seen = new Set<string>();
    for (const label of post.data.tags) {
      const tagName = label.trim();
      const tag = slugifyStr(label);
      if (!tagName || !tag || seen.has(tag)) continue;
      seen.add(tag);

      const group = groups.get(tag);
      if (group) group.posts.push(post);
      else groups.set(tag, { tag, tagName, posts: [post] });
    }
  }

  const byName = new Intl.Collator(config.site.lang);
  return Array.from(groups.values(), group => ({
    ...group,
    count: group.posts.length,
  })).sort((a, b) => b.count - a.count || byName.compare(a.tagName, b.tagName));
}
