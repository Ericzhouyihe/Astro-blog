// Read Astro's static lists and links as published, including under a Pages base.
import { isDeepStrictEqual as equal } from "node:util";
import { slugifyStr } from "../src/utils/slugify.ts";

// These listing templates use non-nested anchors, lists and landmarks.
const blocks = (html, tag) => [...html.matchAll(new RegExp(`(<${tag}\\b[^>]*>)([\\s\\S]*?)</${tag}>`, "gi"))];
const inner = (html, tag) => blocks(html, tag)[0]?.[2] ?? "";
const plain = html => html.replace(/<[^>]*>/g, "").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&").trim();
const sameMembers = (a, b) => equal([...a].sort(), [...b].sort());

export function verifyBrowsing({ page, home, notes, chapterNeighbors, localRoute, attr, check }) {
  const links = (html, from) => blocks(html, "a").map(([, a, body]) => ({ route: localRoute(attr(a, "href"), from), body }));
  const routes = (html, from) => links(html, from).map(link => link.route);
  const byRoute = new Map([...notes].map(([id, note]) => [`posts/${id}/`, note]));

  // Follow the actual next-page links. An orphaned file cannot make a broken
  // paginator pass. Check the reverse links on the way back to page one, too.
  function listing(root, group) {
    const articles = [];
    const pageRoute = n => n === 1 ? root : `${root}${n}/`;
    for (let n = 1; ; n++) {
      const from = pageRoute(n), html = page(from), main = inner(html, "main");
      const batch = routes(inner(main, "ul"), from);
      articles.push(...batch);
      if (group) {
        const desc = plain(inner(main, "p")).replace(group.label, "");
        check(desc.match(/\d+/g)?.includes(String(group.posts.length)), `${from}: wrong displayed total (expected ${group.posts.length})`);
        check(routes(main, from).includes(root.split("/")[0] + "/"), `${from}: missing link to filter index`);
      }
      const pager = blocks(html, "nav").find(([, nav]) => attr(nav, "role") === "navigation");
      const controls = routes(pager?.[2] ?? "", from);
      const next = controls.includes(pageRoute(n + 1));
      const expected = [...(n > 1 ? [pageRoute(n - 1)] : []), ...(next ? [pageRoute(n + 1)] : [])];
      check(sameMembers(controls, expected), `${from}: broken pagination links`);
      if (!next || !batch.length) break;
    }
    return articles;
  }

  const all = listing("posts/");
  check(sameMembers(all, byRoute.keys()), "posts/: paginated list differs from the published notes");
  const recent = blocks(home, "section").find(([, s]) => attr(s, "id") === "recent-posts")?.[2] ?? "";
  check(equal(routes(inner(recent, "ul"), ""), all.slice(0, 5)), "Homepage recent list differs from the five newest posts");
  check(routes(home, "").includes("categories/"), "Homepage has no link to categories/");

  const categories = new Map(), tags = new Map();
  function add(map, key, route) {
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(route);
  }
  for (const [i, route] of all.entries()) {
    const note = byRoute.get(route);
    if (!note) continue;
    const category = note.data.category?.trim().normalize("NFC");
    if (category) add(categories, category, route);
    for (const tag of new Set((note.data.tags ?? []).map(slugifyStr).filter(Boolean))) add(tags, tag, route);
    const [prev, next] = chapterNeighbors.get(route) ?? [all[i + 1], all[i - 1]];
    const expected = [["prev", prev], ["next", next]].filter(([, target]) => target);
    check(equal(note.neighbors, expected), `${route}: incorrect previous/next neighbors (including boundaries)`);
  }

  function filterIndex(html, from, kind) {
    return links(inner(html, "main"), from).filter(({ route }) => route?.startsWith(kind + "/") && route !== kind + "/").map(({ route, body }) => {
      const [name, badge] = blocks(body, "span");
      return { route, label: plain(name?.[2] ?? ""), count: Number(plain(badge?.[2] ?? "").match(/\d+/)?.[0] ?? NaN) };
    });
  }
  for (const [kind, groups] of [["categories", categories], ["tags", tags]]) {
    const from = kind + "/", entries = filterIndex(page(from), from, kind);
    const keys = entries.map(entry => kind === "categories" ? entry.label.normalize("NFC") : slugifyStr(entry.label));
    check(sameMembers(keys, groups.keys()), `${from}: filter names differ from published notes`);
    check(new Set(entries.map(e => e.route)).size === entries.length, `${from}: duplicate filter destination`);
    if (kind === "categories") {
      const byUrl = (a, b) => a.route.localeCompare(b.route);
      check(equal(filterIndex(home, "", kind).sort(byUrl), entries.toSorted(byUrl)), "Homepage category links/counts differ from categories/");
    }
    entries.forEach(({ route, label, count }, i) => {
      const posts = groups.get(keys[i]);
      if (!posts) return;
      check(count === posts.length, `${from}${label}: wrong index count (expected ${posts.length})`);
      if (kind === "tags") {
        check(route === `tags/${keys[i]}/`, `${from}${label}: broken tag URL`);
        const previous = entries[i - 1];
        check(!previous || previous.count > count || (previous.count === count && previous.label.localeCompare(label, "zh-CN") <= 0), `${from}${label}: tag out of order`);
      } else {
        for (const post of posts) check(equal(byRoute.get(post).categories, [route]), `${post}: wrong category link`);
      }
      check(sameMembers(listing(route, { label, posts }), posts), `${route}: paginated articles differ from the notes in this filter`);
    });
  }

  const archive = routes(inner(page("archives/"), "main"), "archives/");
  check(sameMembers(archive.filter(r => r?.startsWith("posts/")), all), "archives/: missing or unexpected notes");
  const redirect = page("archive/").match(/<meta\b[^>]*http-equiv=["']refresh["'][^>]*>/i)?.[0];
  check(localRoute(attr(redirect, "content").split(/url=/i)[1], "archive/") === "archives/", "archive/: legacy redirect does not lead to archives/");
  page("about/");
}
