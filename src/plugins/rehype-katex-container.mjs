import { SKIP, visit } from "unist-util-visit";

// Wrap display math in a scrollable region at build time (no client JS needed)
// and record whether the document contains any KaTeX math for per-page CSS loading
export function rehypeKatexContainer() {
	return (tree, file) => {
		let hasMath = false;
		visit(tree, "element", (node, index, parent) => {
			const classes = node.properties?.className;
			if (!Array.isArray(classes)) return;
			if (classes.includes("katex") || classes.includes("katex-display")) {
				hasMath = true;
			}
			if (!parent || index === undefined) return;
			if (!classes.includes("katex-display")) return;
			const parentClasses = parent.properties?.className;
			if (
				Array.isArray(parentClasses) &&
				parentClasses.includes("katex-display-container")
			)
				return;
			parent.children[index] = {
				type: "element",
				tagName: "div",
				properties: {
					className: ["katex-display-container"],
					tabIndex: 0,
					role: "region",
					ariaLabel: "scrollable container for formulas",
				},
				children: [node],
			};
			return SKIP;
		});
		if (hasMath && file.data?.astro?.frontmatter) {
			file.data.astro.frontmatter.hasMath = true;
		}
	};
}
