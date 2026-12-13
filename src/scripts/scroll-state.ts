// Scroll-driven UI states from sentinels, no scroll listeners

import { closePanels } from "./panels";

// A 1px sentinel is passed once it is above the viewport
const above = (rect: DOMRectReadOnly) => rect.bottom < 0;

export function initScrollState(): void {
	const root = document.documentElement;
	const navbar = document.getElementById("navbar-wrapper");
	const backToTop = document.getElementById("back-to-top-btn");
	const toc = document.getElementById("toc-wrapper");
	const hasBanner = root.classList.contains("enable-banner");

	const checks: Array<{ sentinel: Element; cb: (passed: boolean) => void }> =
		[];
	// Crossings come from the observer; after a navigation all sentinels are read in one batch
	const onPassed = (
		sentinel: Element | null,
		cb: (passed: boolean) => void,
	) => {
		if (!sentinel) return;
		new IntersectionObserver(([entry]) =>
			cb(above(entry.boundingClientRect)),
		).observe(sentinel);
		checks.push({ sentinel, cb });
	};

	// Past the banner: back-to-top, side TOC, collapsible TOC button
	onPassed(document.getElementById("sentinel-banner"), (passed) => {
		backToTop?.classList.toggle("hide", !passed);
		if (hasBanner) toc?.classList.toggle("toc-hide", !passed);
		root.toggleAttribute("data-past-banner", passed);
		document.dispatchEvent(new CustomEvent("past-banner", { detail: passed }));
	});

	// Navbar fades out before it reaches the main panel
	if (hasBanner)
		onPassed(document.getElementById("sentinel-navbar"), (passed) => {
			navbar?.classList.toggle("navbar-hidden", passed);
			if (passed) closePanels();
		});

	// Batch all geometry reads before any DOM writes to avoid forced reflows
	document.addEventListener("router:scrolled", () => {
		const results = checks.map(({ sentinel, cb }) => ({
			passed: above(sentinel.getBoundingClientRect()),
			cb,
		}));
		for (const { passed, cb } of results) cb(passed);
	});
}
