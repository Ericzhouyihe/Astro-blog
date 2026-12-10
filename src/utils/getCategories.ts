import type { CollectionEntry } from "astro:content";
import { getSortedPosts } from "./getSortedPosts";

type Post = CollectionEntry<"posts">;

export type Category = {
  slug: string;
  name: string;
  count: number;
};

/** Raw route segment shared by article links and static paths. */
export function getCategorySlug(name: string): string {
  const label = name.trim().normalize("NFC");
  if (!label) return "";

  // A space owns "-", an uppercase letter owns "_A" ... "_Z", and an
  // escaped code point owns "~hex~". Thus distinct labels stay distinct on
  // case-insensitive filesystems, without consulting other posts or hashing.
  const slug = label.replace(/[^a-z0-9\p{Script=Han}、]/gu, char => {
    if (char === " ") return "-";
    if (/[A-Z]/.test(char)) return `_${char}`;
    return `~${char.codePointAt(0)!.toString(16)}~`;
  });
  return /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/.test(slug) ? `${slug}_` : slug;
}

/** Each group's posts are already in the site's publication order for pagination. */
export function getCategories(posts: Post[]): (Category & { posts: Post[] })[] {
  const groups = new Map<string, Post[]>();
  for (const post of getSortedPosts(posts)) {
    const name = post.data.category?.trim().normalize("NFC");
    if (!name) continue;
    const group = groups.get(name);
    if (group) group.push(post);
    else groups.set(name, [post]);
  }

  return Array.from(groups, ([name, entries]) => ({
    slug: getCategorySlug(name),
    name,
    count: entries.length,
    posts: entries,
  })).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, "zh-CN"));
}
