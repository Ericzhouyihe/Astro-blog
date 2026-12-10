import type { CollectionEntry } from "astro:content";

type Post = CollectionEntry<"posts">;

const series = [
  { id: "python", title: "Python 基础", chapter: /^p(\d+)-/i },
  { id: "agent", title: "AI Agent 智能体", chapter: /^第(\d+)章-/ },
];

/** Group already-visible posts by source filename so custom slugs still work. */
export function getSeries(posts: Post[]) {
  return series.map(({ id, title, chapter }) => ({
    id,
    title,
    entries: posts.flatMap(post => {
      const filename = post.filePath?.split(/[/\\]/).pop() ?? post.id;
      const match = chapter.exec(filename);
      return match ? [{ post, number: Number(match[1]) }] : [];
    }).sort((a, b) => a.number - b.number || a.post.id.localeCompare(b.post.id)),
  }));
}

export function getChapterNeighbors(posts: Post[]) {
  const neighbors = new Map<string, { prev?: Post; next?: Post }>();
  for (const { entries } of getSeries(posts)) {
    entries.forEach(({ post }, index) => {
      neighbors.set(post.id, {
        prev: entries[index - 1]?.post,
        next: entries[index + 1]?.post,
      });
    });
  }
  return neighbors;
}
