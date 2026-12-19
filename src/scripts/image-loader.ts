// Reconcile already-settled ImageWrapper images (cache hits, SPA swaps)

import { afterTransition, nextPaint, readCssMs } from "@utils/motion-utils";

function hideLoadingBar(
	img: HTMLImageElement,
	instant: boolean,
	fallbackMs: number,
): void {
	const bar = img.parentElement?.querySelector<HTMLElement>(".loading-bar");
	if (!bar) return;
	const inner = bar.firstElementChild as HTMLElement | null;
	if (instant) {
		bar.style.transition = "none";
		bar.style.opacity = "0";
		if (inner) inner.style.animation = "none";
		return;
	}
	bar.style.opacity = "0";
	if (inner) {
		afterTransition(bar, "opacity", fallbackMs, () => {
			if (inner.isConnected) inner.style.animation = "none";
		});
	}
}

function revealImage(
	img: HTMLImageElement,
	instant: boolean,
	fallbackMs: number,
): void {
	if (instant) {
		img.style.transition = "none";
		img.style.opacity = "1";
		hideLoadingBar(img, true, fallbackMs);
		nextPaint(() => {
			if (img.isConnected) img.style.transition = "";
		});
	} else {
		img.style.opacity = "1";
		hideLoadingBar(img, false, fallbackMs);
	}
	const err = img.parentElement?.querySelector<HTMLElement>(".error-icon");
	if (err) err.style.opacity = "0";
}

function failImage(
	img: HTMLImageElement,
	instant: boolean,
	fallbackMs: number,
): void {
	hideLoadingBar(img, instant, fallbackMs);
	img.style.opacity = "0";
	const err = img.parentElement?.querySelector<HTMLElement>(".error-icon");
	if (err) err.style.opacity = "1";
}

export function syncImages(root: ParentNode = document, instant = false): void {
	const fallbackMs = instant ? 0 : readCssMs("--duration-page", 300) + 60;
	for (const img of root.querySelectorAll<HTMLImageElement>(
		"img.image-content",
	)) {
		if (!img.complete) continue;
		if (img.naturalWidth > 0) revealImage(img, instant, fallbackMs);
		else failImage(img, instant, fallbackMs);
	}
}

export function initImageLoader(): void {
	syncImages(document, false);
	// Cover both custom region swaps (#main, #main-after) and fallback full-body swaps
	document.addEventListener("astro:after-swap", () =>
		syncImages(document, true),
	);
}
