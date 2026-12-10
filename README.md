# 一人一口粥

[eric zhou](https://github.com/Ericzhouyihe) 的中文技术博客，记录算法、计算机视觉和工程实践。主题为 [AstroPaper v7.2.1](https://github.com/satnaing/astro-paper/tree/v7.2.1)。

## 本地运行

使用 **Node.js 24** 和 **pnpm 11.3.0**。在仓库根目录运行：

```sh
pnpm install --frozen-lockfile
pnpm run dev
```

发布前先检查，再构建并预览。Pagefind 搜索索引随构建生成，验证搜索请使用构建后的预览：

```sh
pnpm run check
pnpm run build
pnpm run preview
```

构建后运行 `node scripts/verify-site.mjs`，可核对笔记旧地址、正文配图、公式、Mermaid、章节顺序和搜索索引。`[legacy source]` 表示原笔记已引用仓库中不存在的文件（目前为 Pandas 和 Matplotlib 两篇中的 `./Files/` 配图），不是迁移删除了附件。

## 写文章

运行 `pnpm run new-post "学习笔记"`，在 `src/content/posts/学习笔记.md` 填写生成的标题、发布日期、摘要和标签，再编写正文。配图放在文章目录下的 `assets/` 中，使用相对路径引用。

- **文章互链**：例如 `[Bagging 集成学习](./Bagging-集成学习.md)`。指向已有文章的 Markdown 文件链接会在构建时转换为站内地址，可附加 `#章节锚点`，不必手写 `/Astro-blog/` 前缀。
- **图表**：使用 `mermaid` 围栏代码块，保留可编辑的图源。例如：

```mermaid
flowchart LR
  A[编辑文章] --> B[构建预览]
```

数学公式使用 `$...$`（行内）或 `$$...$$`（独立公式块）。

## 部署到 GitHub Pages

在仓库 **Settings > Pages > Build and deployment > Source** 选择 **GitHub Actions**。推送到 `main`，或在 Actions 中手动运行 [Deploy to GitHub Pages](.github/workflows/build.yml)。

工作流将 `actions/configure-pages` 返回的实际站点地址（`${{ steps.pages.outputs.base_url }}`）作为 `PAGES_BASE_URL` 传给构建，再上传 `dist/`。未绑定自定义域名时，本仓库的默认项目页为 `https://ericzhouyihe.github.io/Astro-blog/`；最终访问地址以工作流的 `github-pages` 部署记录为准。
