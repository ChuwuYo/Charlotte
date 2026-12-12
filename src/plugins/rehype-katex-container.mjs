import { SKIP, visit } from "unist-util-visit";

// Wrap display math in a scrollable region at build time (no client JS needed)
export function rehypeKatexContainer() {
	return (tree) => {
		visit(tree, "element", (node, index, parent) => {
			if (!parent || index === undefined) return;
			const classes = node.properties?.className;
			if (!Array.isArray(classes) || !classes.includes("katex-display")) return;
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
	};
}
