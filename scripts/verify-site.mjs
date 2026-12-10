// Read-only checks against an already built Astro + Pagefind site.
// Usage: node scripts/verify-site.mjs [dist]
import { globSync, readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { slug } from "github-slugger";
import { parseFrontmatter } from "@astrojs/markdown-remark";
import { verifyBrowsing } from "./verify-browsing.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
const posts = path.join(root, "src/content/posts");
const dist = path.resolve(process.argv[2] || path.join(root, "dist"));
const text = file => readFileSync(file, "utf8");
const isFile = file => statSync(file, { throwIfNoEntry: false })?.isFile();
const errors = new Set(), legacy = new Set();
const check = (ok, message) => { if (!ok) errors.add(message); };

// Read real tags from generated HTML, not escaped Markdown examples or comments.
const tags = (html, name) => html.match(new RegExp(`<${name}\\b(?:[^>"']|"[^"]*"|'[^']*')*>`, "gi")) || [];
function attr(tag, name) {
  const m = tag?.match(new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, "i"));
  return (m?.[1] ?? m?.[2] ?? m?.[3] ?? "").replace(/&amp;/g, "&");
}
function page(route) {
  const file = path.join(dist, route, "index.html");
  if (isFile(file)) return text(file).replace(/<!--[\s\S]*?-->/g, "");
  errors.add(`Missing ${path.relative(dist, file)}`);
  return "";
}

function verify() {
  const home = page("");
  if (!home) throw new Error(`No built homepage at ${path.join(dist, "index.html")}`);
  const canonical = attr(tags(home, "link").find(t => attr(t, "rel") === "canonical"), "href");
  if (!canonical && !process.env.PAGES_BASE_URL) throw new Error("Cannot infer base: no homepage canonical or PAGES_BASE_URL");
  const site = new URL(canonical || process.env.PAGES_BASE_URL);
  site.pathname = site.pathname.replace(/\/*$/, "/");
  const base = decodeURIComponent(site.pathname);
  const localPath = url => {
    const pathname = decodeURIComponent(url.pathname);
    if (url.origin !== site.origin || !pathname.startsWith(base)) return null;
    const rel = pathname.slice(base.length);
    if (/\\|(?:^|\/)\.\.(?:\/|$)/.test(rel)) return null;
    return rel;
  };

  const localRoute = (href, from) => {
    if (!href) return null;
    const rel = localPath(new URL(href, new URL(from || ".", site)));
    return rel && rel.replace(/\/?$/, "/");
  };

  // Only vault-root notes publish; don't count blank Obsidian notes or templates.
  const notes = new Map();
  for (const name of readdirSync(posts)) {
    if (!/\.mdx?$/i.test(name) || /^(?:[._]|Untitled|未命名)/.test(name)) continue;
    const source = text(path.join(posts, name));
    const { frontmatter: data } = parseFrontmatter(source);
    if (data.draft || (data.private != null && ![false, "false"].includes(data.private)) ||
        ("publish" in data && ![true, "true"].includes(data.publish)) || data.published === false) continue;
    const id = data.slug || slug(name.replace(/\.mdx?$/i, ""));
    check(!notes.has(id), `Duplicate note slug: ${id}`);
    notes.set(id, { name, source, data });
  }
  for (const sample of ["BP-神经网络", "第1章-大模型与Agent基础概念"]) check(notes.has(slug(sample)), `Missing sample note: ${sample}`);
  for (const file of globSync("posts/**/index.html", { cwd: dist })) {
    const [, ...parts] = path.dirname(file).split(/[\\/]/);
    const id = parts.join("/");
    check(!id || /^\d+$/.test(id) || notes.has(id), `Unexpected post: ${file}`);
  }
  const imageCount = { local: 0, external: 0 };
  for (const [id, note] of notes) {
    const { name, source } = note;
    const route = `posts/${id}/`, html = page(route);
    if (!html) continue;
    const article = html.match(/<article\b[^>]*>([\s\S]*?)<\/article>/i);
    const body = article?.[1];
    if (!body) { errors.add(`${name}: missing article body`); continue; }
    // Ignore links inside the Markdown body when checking template navigation.
    const before = html.slice(0, article.index).split(/<main\b/i).pop();
    const after = html.slice(article.index + article[0].length).split(/<\/main>/i)[0];
    note.categories = tags(before, "a").map(a => localRoute(attr(a, "href"), route)).filter(r => r?.startsWith("categories/") && r !== "categories/");
    note.neighbors = tags(after, "a").filter(a => /^(prev|next)$/.test(attr(a, "rel")))
      .map(a => [attr(a, "rel"), localRoute(attr(a, "href"), route)]);
    const url = new URL(route, site);
    // Downgrade only a reference present in the note AND already missing beside
    // its source. A missing optimized file or wrong base is a build failure.
    function broken(raw, kind) {
      const ref = raw.split(/[?#]/, 1)[0];
      const decoded = decodeURIComponent(ref);
      const sourcePath = decoded.replace(/^\/?src\/content\/posts\//, "");
      const relative = !/^(?:[\w+.-]+:|[\\/])/.test(sourcePath);
      const original = [ref, decoded].some(s => [")", "#", "?", " ", ">"].some(end => source.includes(`](${s}${end}`)) || source.includes(`="${s}"`) || source.includes(`='${s}'`));
      (relative && original && !isFile(path.resolve(posts, sourcePath)) ? legacy : errors)
        .add(`${name}: ${kind} ${raw}`);
    }
    const images = tags(body, "img");
    for (const t of images) {
      const raw = attr(t, "src");
      if (!raw) { errors.add(`${name}: img without src`); continue; }
      const target = new URL(raw, url);
      if (target.protocol === "data:") continue;
      if (target.origin !== site.origin) { imageCount.external++; continue; }
      imageCount.local++;
      const rel = localPath(target);
      if (!rel || !isFile(path.join(dist, rel))) broken(raw, "missing image");
    }
    const links = tags(body, "a").map(t => attr(t, "href")).filter(Boolean);
    for (const raw of links) {
      const target = new URL(raw, url);
      if (target.origin !== site.origin || raw.startsWith("#")) continue;
      if (/\.mdx?$/i.test(target.pathname)) broken(raw, "unconverted Markdown link");
      else if (/\/posts\//.test(target.pathname)) {
        const rel = localPath(target);
        check(rel && isFile(path.join(dist, rel, "index.html")), `${name}: broken post link ${raw}`);
      }
    }
    if (name === "BP-神经网络.md") {
      check(images.some(t => attr(t, "alt") === "BP网络举例" && new URL(attr(t, "src"), url).origin === site.origin), `${name}: missing BP diagram`);
      check(/<annotation\b[^>]*>l_1=5<\/annotation>/.test(body) && /\bkatex-display\b/.test(body), `${name}: missing rendered inline/display math`);
      check(links.some(h => localPath(new URL(h, url)) === `posts/${slug("PyTorch-基础-API")}/`), `${name}: relative PyTorch note link was not converted`);
    }
    if (name === "第1章-大模型与Agent基础概念.md") {
      check(/<div\b[^>]*\sdata-note-diagram\b[^>]*>\s*<pre\b[^>]*>\s*flowchart LR\s+input\(\[[^<\n]*The quick brown fox/.test(body), `${name}: missing transformed token diagram`);
    }
  }

  const search = page("search");
  const widget = tags(search, "div").find(t => attr(t, "id") === "pagefind-search");
  const bundle = attr(widget, "data-bundle-path");
  check(bundle && localPath(new URL(bundle, new URL("search/", site))) === "pagefind/", "Search UI has wrong Pagefind bundle path");
  for (const file of ["pagefind.js", "pagefind-entry.json"]) check(isFile(path.join(dist, "pagefind", file)), `Missing pagefind/${file}`);

  const series = page("series");
  const chapterNeighbors = new Map();
  for (const [section, pattern] of [["python", /^p(\d+)-/i], ["agent", /^第(\d+)章-/]]) {
    const expected = [...notes].filter(([, n]) => pattern.test(n.name)).sort(([, a], [, b]) => +a.name.match(pattern)[1] - +b.name.match(pattern)[1]).map(([id]) => `posts/${id}/`);
    const block = [...series.matchAll(/<section\b([^>]*)>([\s\S]*?)<\/section>/gi)].find(m => attr(`<section${m[1]}>`, "aria-labelledby") === section);
    const actual = tags(block?.[2] || "", "a").map(t => localPath(new URL(attr(t, "href"), new URL("series/", site))));
    check(expected.length && JSON.stringify(actual) === JSON.stringify(expected), `Series ${section}: missing, unexpected or out-of-order chapters`);
    expected.forEach((route, i) => chapterNeighbors.set(route, [expected[i - 1], expected[i + 1]]));
  }
  verifyBrowsing({ page, home, notes, chapterNeighbors, localRoute, attr, check });
  for (const msg of legacy) console.warn(`[legacy source] ${msg}`);
  console.log(`${site.href}: ${notes.size} notes; ${imageCount.local} local article images; ${imageCount.external} off-site images not fetched; ${legacy.size} legacy warnings.`);
}
try { verify(); } catch (err) { errors.add(err.message); }
for (const msg of errors) console.error(`[FAIL] ${msg}`);
process.exitCode = errors.size ? 1 : 0;
