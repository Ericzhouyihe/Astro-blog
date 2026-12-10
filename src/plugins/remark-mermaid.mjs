import { visit } from "unist-util-visit";

/** Convert Mermaid fences before the highlighter sees a pre > code block. */
export function remarkMermaid() {
  return tree => {
    visit(tree, "code", (node, index, parent) => {
      if (node.lang?.toLowerCase() !== "mermaid" || !parent || index == null) return;

      // A HAST text node preserves the literal source, including <, &, and
      // Markdown-looking labels. Never interpolate the diagram as HTML.
      parent.children[index] = {
        type: "paragraph",
        position: node.position,
        children: [],
        data: {
          hName: "div",
          hProperties: { "data-note-diagram": "" },
          hChildren: [{
            type: "element",
            tagName: "pre",
            properties: {},
            children: [{ type: "text", value: node.value }],
          }],
        },
      };
    });
  };
}
