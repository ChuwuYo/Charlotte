import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { visit } from "unist-util-visit";

const publicDir = fileURLToPath(new URL("../../public/", import.meta.url));

// Lazy-load and async-decode Markdown images, and add width/height to /public images to avoid layout shift
export function rehypePublicImageSize() {
	return async (tree) => {
		const imgs = [];
		visit(tree, "element", (node) => {
			if (node.tagName !== "img") return;
			node.properties ??= {};
			const p = node.properties;
			p.loading ||= "lazy";
			p.decoding ||= "async";
			const { src, width, height } = p;
			if (width || height) return;
			if (
				typeof src !== "string" ||
				!src.startsWith("/") ||
				src.startsWith("//")
			)
				return;
			imgs.push(node);
		});
		await Promise.all(
			imgs.map(async (node) => {
				// Unreadable paths and files are skipped; the image renders without a size
				try {
					const rel = node.properties.src
						.split(/[?#]/)[0]
						.slice(1)
						.split("/")
						.map(decodeURIComponent)
						.join("/");
					const file = path.resolve(publicDir, rel);
					if (!file.startsWith(publicDir) || !existsSync(file)) return;
					const { width, height } = await sharp(file).metadata();
					if (width && height)
						Object.assign(node.properties, { width, height });
				} catch {}
			}),
		);
	};
}
