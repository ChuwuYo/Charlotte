import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { raw } from "hast-util-raw";
import sharp from "sharp";
import { SKIP, visit } from "unist-util-visit";

const publicDir = fileURLToPath(new URL("../../public/", import.meta.url));

// Lazy-load and async-decode Markdown images (incl. raw HTML), and add width/height to /public images to avoid layout shift
export function rehypePublicImageSize() {
	return async (tree) => {
		const imgs = [];
		const processImg = (node) => {
			if (node.tagName !== "img") return;
			node.properties.loading ??= "lazy";
			node.properties.decoding ??= "async";
			const { src, width, height } = node.properties;
			if (width || height) return;
			if (
				typeof src !== "string" ||
				!src.startsWith("/") ||
				src.startsWith("//")
			)
				return;
			imgs.push(node);
		};
		visit(tree, (node, index, parent) => {
			if (
				node.type === "raw" &&
				parent &&
				index !== undefined &&
				/<img\b/i.test(node.value)
			) {
				const { children } = raw({ type: "root", children: [node] });
				for (const child of children) visit(child, "element", processImg);
				parent.children.splice(index, 1, ...children);
				return [SKIP, index + children.length];
			}
			if (node.type === "element") processImg(node);
		});
		await Promise.all(
			imgs.map(async (node) => {
				// Unreadable paths and files are skipped; the image renders without a size
				try {
					const file =
						publicDir +
						decodeURI(node.properties.src.split(/[?#]/)[0]).slice(1);
					if (!existsSync(file)) return;
					const { width, height } = await sharp(file).metadata();
					if (width && height)
						Object.assign(node.properties, { width, height });
				} catch {}
			}),
		);
	};
}
