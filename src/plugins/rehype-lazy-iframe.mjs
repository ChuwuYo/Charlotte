import { visit } from "unist-util-visit";

// Lazy-load every embed (YouTube, Bilibili, etc.) and keep its aspect ratio
export function rehypeLazyIframe() {
	return (tree) => {
		visit(tree, "element", (node) => {
			if (node.tagName !== "iframe") return;
			node.properties ??= {};
			const p = node.properties;
			p.loading ||= "lazy";
			// Keep the width/height attribute ratio when max-width shrinks it; embeds
			// without a height (e.g. Bilibili) default to a 16:9 player
			const w = Number(p.width);
			const h = Number(p.height);
			let ratio;
			if (w > 0 && h > 0) ratio = `aspect-ratio: ${w} / ${h}; height: auto;`;
			else if (!p.height)
				ratio = `${p.width ? "" : "width: 100%; "}aspect-ratio: 16 / 9; height: auto;`;
			if (ratio) p.style = `${ratio}${p.style ? ` ${p.style}` : ""}`;
		});
	};
}
