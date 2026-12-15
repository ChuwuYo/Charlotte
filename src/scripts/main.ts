// Frame behaviors run once; page behaviors run for each page, including client-side navigations
import { initArchiveFilter } from "./archive-filter";
import { initBackToTop } from "./back-to-top";
import { initBannerTypewriter } from "./banner-typewriter";
import { initCodeCopy } from "./code-copy";
import {
	initCollapsibleToc,
	initCollapsibleTocButton,
} from "./collapsible-toc";
import { initDisplaySettings } from "./display-settings";
import { initDropdowns } from "./dropdown";
import { initImageLoader } from "./image-loader";
import { initLinkWarmup } from "./link-warmup";
import { initPageScrollbar } from "./page-scrollbar";
import { initPanels } from "./panels";
import { initRouter } from "./router";
import { initScrollState } from "./scroll-state";
import { initSearch } from "./search";
import { initThemeSwitch } from "./theme-switch";
import { initToc } from "./toc";
import { initUptime } from "./uptime";
import { initWidgetCollapse } from "./widget-collapse";

// Filter /archive/ before router's astro:after-swap measures frame height
initArchiveFilter();
initRouter();
initScrollState();
initCollapsibleTocButton();
initPageScrollbar();
initToc();
initBackToTop();
initPanels();
initThemeSwitch();
initDisplaySettings();
initSearch();
initDropdowns();
initWidgetCollapse();
initCodeCopy();
initUptime();
initLinkWarmup();
initBannerTypewriter();
initImageLoader();

const LIGHTBOX_IMG = ".custom-md img, #post-cover img";
const seen = new WeakSet<Element>();
let page: AbortController | undefined;
let lightboxPromise: Promise<typeof import("./lightbox")> | undefined;
let lightboxMod: typeof import("./lightbox") | undefined;

function loadLightbox() {
	if (!lightboxPromise) {
		lightboxPromise = import("./lightbox")
			.then((m) => {
				lightboxMod = m;
				return m;
			})
			.catch((error) => {
				lightboxPromise = undefined;
				throw error;
			});
	}
	return lightboxPromise;
}

function isZoomableImage(
	target: EventTarget | null,
): target is HTMLImageElement {
	return (
		target instanceof HTMLImageElement &&
		target.matches(LIGHTBOX_IMG) &&
		!target.closest("a[href]")
	);
}

// Warm PhotoSwipe on desktop pointer hover/press; touch loads on unambiguous click
const warmLightbox = (e: PointerEvent) => {
	if (lightboxPromise || e.pointerType === "touch") return;
	if (isZoomableImage(e.target)) loadLightbox().catch(() => {});
};
document.addEventListener("pointerover", warmLightbox, { passive: true });
document.addEventListener("pointerdown", warmLightbox, { passive: true });
document.addEventListener("click", (e) => {
	if (
		e.defaultPrevented ||
		e.button !== 0 ||
		e.metaKey ||
		e.ctrlKey ||
		e.shiftKey ||
		e.altKey
	)
		return;
	if (!isZoomableImage(e.target)) return;
	const img = e.target;
	e.preventDefault();
	const point = e.clientX || e.clientY ? { x: e.clientX, y: e.clientY } : null;
	const signal = page?.signal;
	loadLightbox()
		.then((m) => {
			if (signal?.aborted || !img.isConnected) return;
			m.openLightbox(img, point);
		})
		.catch(() => {});
});

function initPage() {
	const main = document.getElementById("main");
	if (!main || seen.has(main)) return;
	seen.add(main);
	page = new AbortController();
	initCollapsibleToc(page.signal);
}

function cleanupPage() {
	page?.abort();
	lightboxMod?.closeLightbox();
}

initPage();
document.addEventListener("astro:page-load", initPage);
document.addEventListener("astro:before-swap", cleanupPage);
