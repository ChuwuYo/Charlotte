// ClientRouter navigation: the frame stays in place, only the content regions are swapped

import { swapFunctions } from "astro:transitions/client";
import {
	holdNavbar,
	NAVBAR,
	NAVBAR_ROW,
	navbarHidden,
	navbarTop,
} from "@utils/navbar-utils";
import {
	cancelSidebarTransition,
	DESKTOP_MQ,
	isSidebarHidden,
	syncSidebarInert,
} from "@utils/setting-utils";
import { routeAssets, sameOrigin } from "./asset-manifest";
import { syncImages } from "./image-loader";
import { closePanels } from "./panels";

// Swapped content regions, including the side TOC scroller and the floating TOC
const REGIONS = [
	"main",
	"main-after",
	"toc-inner-wrapper",
	"collapsible-toc-region",
];
// Root attributes owned by the client that the new document does not carry
const KEEP_ATTRS = [
	"data-no-enter",
	"data-frame-move",
	"data-overlay-scrollbar",
	"data-past-banner",
	"data-no-transition",
	"data-theme-mode",
	"data-sidebar-mode",
	"data-navigating",
];
// Set by the router on the live root during a navigation
const ASTRO_ATTRS = ["data-astro-transition", "data-astro-transition-fallback"];

const root = document.documentElement;
const base = import.meta.env.BASE_URL.replace(/\/?$/, "/");

const rel = (path: string) =>
	path.startsWith(base) ? path.slice(base.length) : null;
const pageIndex = (path: string) => {
	const r = rel(path);
	if (r === "") return 1;
	return Number(r?.match(/^(\d+)\/$/)?.[1]) || 0;
};

// forwards/backwards between list pages, otherwise ""
function direction(from: URL, to: URL): string {
	const a = pageIndex(from.pathname);
	const b = pageIndex(to.pathname);
	if (!a || !b || a === b) return "";
	return b > a ? "forwards" : "backwards";
}

// CSS time token in ms ("700ms" or ".7s")
function ms(name: string): number {
	const v = getComputedStyle(root).getPropertyValue(name).trim();
	const n = Number.parseFloat(v) || 0;
	return v.endsWith("ms") ? n : n * 1000;
}
const wait = (t: number) => new Promise((r) => setTimeout(r, t));
const reducedMotion = () =>
	matchMedia("(prefers-reduced-motion: reduce)").matches;

let frameTimer = 0;
let frameAnims: Animation[] = [];
// Held from the old page capture until the swap and the frame move finish
let releaseNavbar = () => {};

let progressTimer = 0;
let progressFrame = 0;

function getProgressBar(): HTMLElement {
	let bar = document.getElementById("nav-progress");
	if (!bar) {
		bar = document.createElement("div");
		bar.id = "nav-progress";
		bar.setAttribute("aria-hidden", "true");
		document.body.append(bar);
	}
	return bar;
}

function startProgress(signal: AbortSignal, isPrevented: () => boolean) {
	clearTimeout(progressTimer);
	cancelAnimationFrame(progressFrame);
	progressTimer = window.setTimeout(() => {
		progressTimer = 0;
		if (signal.aborted || isPrevented()) return;
		const bar = getProgressBar();
		bar.dataset.state = "";
		progressFrame = requestAnimationFrame(() => {
			progressFrame = 0;
			if (signal.aborted || isPrevented()) return;
			bar.dataset.state = "loading";
		});
	}, 120);
}

function finishProgress(aborted = false) {
	clearTimeout(progressTimer);
	progressTimer = 0;
	cancelAnimationFrame(progressFrame);
	progressFrame = 0;
	const bar = document.getElementById("nav-progress");
	if (bar?.dataset.state !== "loading") return;
	bar.dataset.state = aborted ? "" : "done";
}

let navBusy = false;

function syncNavBusy() {
	const busy =
		root.hasAttribute("data-navigating") ||
		root.hasAttribute("data-frame-move");
	if (busy === navBusy) return;
	navBusy = busy;
	document.dispatchEvent(new Event(busy ? "router:busy" : "router:idle"));
}

function setNavigating(busy: boolean) {
	root.toggleAttribute("data-navigating", busy);
	syncNavBusy();
}

function cancelFrameMove() {
	clearTimeout(frameTimer);
	frameTimer = 0;
	delete root.dataset.frameMove;
	for (const anim of frameAnims) anim.cancel();
	frameAnims = [];
	syncNavBusy();
}

// Banner transitions run while the attribute is set (copied onto the new root);
// the timer releases the hold of the navigation that started it
function markFrameMove(duration: number, release: () => void) {
	if (!root.hasAttribute("data-frame-move")) root.dataset.frameMove = "";
	syncNavBusy();
	clearTimeout(frameTimer);
	frameTimer = window.setTimeout(() => {
		frameTimer = 0;
		delete root.dataset.frameMove;
		release();
		syncNavBusy();
	}, duration);
}

// Frame parts that move with the page; the sticky sidebar is measured inside the grid
const FRAME = ["banner-wrapper", "main-grid"];
const STICKY = "sidebar-sticky";
const top = (id: string) =>
	document.getElementById(id)?.getBoundingClientRect().top;

const measure = (): Record<string, number | undefined> => ({
	...Object.fromEntries(
		[...FRAME, STICKY, NAVBAR_ROW].map((id) => [id, top(id)]),
	),
	[NAVBAR]: navbarTop(),
	hidden: navbarHidden() ? 1 : 0,
});

// FLIP: frame parts start at their old screen position and slide into place;
// at most `travel` of the scroll change is animated
function moveFrame(
	before: Record<string, number | undefined>,
	scrolled: number,
	travel: number,
	duration: number,
	sidebarWasHidden: boolean,
) {
	const after = measure();
	const easing = getComputedStyle(root).getPropertyValue("--ease-standard");
	const skip = scrolled - Math.max(-travel, Math.min(travel, scrolled));
	const offset = (id: string) => {
		const a = before[id];
		const b = after[id];
		return a === undefined || b === undefined ? 0 : a - b + skip;
	};
	const moves: [string, number][] = FRAME.map((id) => [id, offset(id)]);
	// A stuck sidebar keeps its screen position without ever sliding up into <Profile />
	const sidebarHiddenDesktop =
		matchMedia(DESKTOP_MQ).matches && (sidebarWasHidden || isSidebarHidden());
	const stickyBy = offset(STICKY) - skip - offset("main-grid");
	if (!sidebarHiddenDesktop && travel && stickyBy > 0)
		moves.push([STICKY, stickyBy]);
	// Navbar: a stuck one stays put; a hidden one shows at once and enters with the page
	const from = before[NAVBAR];
	const to = after[NAVBAR];
	if (before.hidden && !after.hidden) moves.push([NAVBAR, offset(NAVBAR_ROW)]);
	else if (!before.hidden && from !== undefined && to !== undefined)
		moves.push([NAVBAR, Math.max(-travel, Math.min(travel, from - to))]);
	// All own translates are read before any animation starts
	const slides = moves.flatMap(([id, by]) => {
		const el = document.getElementById(id);
		if (!el || Math.abs(by) < 0.5) return [];
		return [{ el, by, own: getComputedStyle(el).translate }];
	});
	// Keyframes add to the element's own translate
	frameAnims = slides.map(({ el, by, own }) => {
		const [x, y] = own === "none" ? ["0px", "0px"] : [...own.split(" "), "0px"];
		const base = Number.parseFloat(y);
		return el.animate(
			[{ translate: `${x} ${base + by}px` }, { translate: `${x} ${base}px` }],
			{ duration, easing },
		);
	});
}

// Root attributes: only changed ones are written, missing ones removed
function swapRootAttributes(doc: Document) {
	const next = doc.documentElement;
	for (const { name } of [...root.attributes])
		if (
			!next.hasAttribute(name) &&
			!KEEP_ATTRS.includes(name) &&
			!ASTRO_ATTRS.includes(name)
		)
			root.removeAttribute(name);
	for (const { name, value } of next.attributes) {
		if (ASTRO_ATTRS.includes(name) && root.hasAttribute(name)) continue;
		if (root.getAttribute(name) !== value) root.setAttribute(name, value);
	}
}

function swapRegions(doc: Document, enter: string) {
	swapFunctions.deselectScripts(doc);
	swapRootAttributes(doc);
	swapFunctions.swapHeadElements(doc);
	for (const el of document.querySelectorAll(".astro-route-announcer"))
		el.remove();
	const restoreFocus = swapFunctions.saveFocus();
	for (const id of REGIONS) {
		const next = doc.getElementById(id);
		if (!next) continue;
		next.dataset.enter = enter;
		document.getElementById(id)?.replaceWith(next);
	}
	restoreFocus();
	const main = document.getElementById("main");
	if (main) syncImages(main, true);
}

const linked = (sel: string) => !!document.querySelector(sel);

const pendingStyles = new Map<string, Promise<void>>();

// Fetches CSS into the cache; resolves when loaded or failed
function preloadStyle(href: string) {
	if (!sameOrigin(href)) return;
	const escaped = CSS.escape(href);
	if (linked(`link[rel=stylesheet][href="${escaped}"]`)) return;
	const inflight = pendingStyles.get(href);
	if (inflight) return inflight;
	if (linked(`link[rel=preload][as=style][href="${escaped}"]`)) return;
	const promise = new Promise<void>((resolve) => {
		const link = document.createElement("link");
		link.rel = "preload";
		link.as = "style";
		link.href = href;
		const done = () => {
			pendingStyles.delete(href);
			resolve();
		};
		link.addEventListener("load", done, { once: true });
		link.addEventListener("error", done, { once: true });
		document.head.append(link);
	});
	pendingStyles.set(href, promise);
	return promise;
}

// Fetches and compiles a module without running it
function preloadModule(src: string) {
	if (!sameOrigin(src)) return;
	const v = CSS.escape(src);
	if (linked(`script[src="${v}"], link[href="${v}"]`)) return;
	const link = document.createElement("link");
	link.rel = "modulepreload";
	link.href = src;
	document.head.append(link);
}

// Assets the next document references that the manifest did not list
function preloadFromDocument(doc: Document | undefined) {
	if (!doc || doc === document) return;
	// Only warm the first two eager images before swap; lazy body images load on scroll
	const imgs = REGIONS.flatMap((id) => [
		...(doc.getElementById(id)?.querySelectorAll('img:not([loading="lazy"])') ??
			[]),
	]);
	for (const el of imgs.slice(0, 2)) {
		if (!el.getAttribute("src")) continue;
		const img = new Image();
		img.decoding = "async";
		img.sizes = el.getAttribute("sizes") ?? "";
		img.srcset = el.getAttribute("srcset") ?? "";
		img.src = el.getAttribute("src") ?? "";
	}
	const hrefs = [...doc.body.querySelectorAll("link[rel=stylesheet]")].map(
		(link) => link.getAttribute("href"),
	);
	return Promise.all(hrefs.map((href) => href && preloadStyle(href)));
}

// Scroll travel animated on push: the frame's on-screen extent, at least one viewport
function travelFor(scrolled: number) {
	const ids = ["top-row", "banner-wrapper"];
	if (matchMedia(DESKTOP_MQ).matches && !isSidebarHidden()) ids.push("sidebar");
	const bottom = Math.max(
		...ids.map(
			(id) => document.getElementById(id)?.getBoundingClientRect().bottom ?? 0,
		),
	);
	return Math.min(scrolled, Math.max(innerHeight, bottom + scrolled));
}

export function initRouter(): void {
	let enter = "";
	let traverse = false;
	let navSeq = 0;
	let activeNav = 0;
	let flip:
		| {
				before: ReturnType<typeof measure>;
				from: number;
				travel: number;
				duration: number;
				sidebarWasHidden: boolean;
		  }
		| undefined;

	document.addEventListener("astro:before-preparation", (e) => {
		if (e.defaultPrevented) return;
		const navId = ++navSeq;
		activeNav = navId;
		closePanels();
		if (cancelSidebarTransition()) {
			document.dispatchEvent(new Event("router:scrolled"));
		}
		traverse = e.navigationType === "traverse";
		enter = traverse ? "" : direction(e.from, e.to);
		const motion = !reducedMotion();
		if (motion && enter) {
			root.dataset.leaving = enter;
		} else if (!enter) {
			// Keep the current page crisp; show a top hairline bar only if loading > 120ms
			startProgress(e.signal, () => e.defaultPrevented);
		}
		// This navigation's navbar hold. An aborted navigation never swaps, so
		// nothing else clears its leave state or releases its hold
		let release: (() => void) | undefined;
		e.signal.addEventListener(
			"abort",
			() => {
				release?.();
				if (navId !== activeNav) return;
				finishProgress(true);
				delete root.dataset.leaving;
				setNavigating(false);
			},
			{ once: true },
		);
		// Only pause for exit slide on directional list pagination; article/page
		// navigations start the 700ms scroll recovery immediately without stalling
		const leave = motion && enter ? wait(ms("--duration-fast")) : undefined;
		// HTML, CSS and modules load in parallel; the swap waits for HTML and CSS only
		const { styles, scripts } = routeAssets(e.to.pathname);
		const css = Promise.all(styles.map(preloadStyle));
		for (const src of scripts) preloadModule(src);
		const load = e.loader;
		e.loader = async () => {
			if (e.signal.aborted || e.defaultPrevented) return;
			if (navId === activeNav) setNavigating(true);
			try {
				await Promise.all([
					load().then(() => {
						if (e.signal.aborted || e.defaultPrevented) return;
						return preloadFromDocument(e.newDocument);
					}),
					css,
					leave,
				]);
			} catch (err) {
				if (navId === activeNav) {
					finishProgress(true);
					delete root.dataset.leaving;
					setNavigating(false);
				}
				throw err;
			}
			// Aborted or fell back while loading: no swap follows, so clean up
			if (e.signal.aborted || e.defaultPrevented) {
				if (navId === activeNav) {
					finishProgress(true);
					delete root.dataset.leaving;
					setNavigating(false);
				}
				return;
			}
			finishProgress(false);
			// The view transition captures the old page right after loading
			releaseNavbar();
			releaseNavbar = release = holdNavbar();
		};
	});

	document.addEventListener("astro:before-swap", (e) => {
		flip = undefined;
		cancelFrameMove();
		cancelSidebarTransition({ settleScroll: false });
		const next = e.newDocument.documentElement;
		next.classList.toggle("dark", root.classList.contains("dark"));
		next.setAttribute("style", root.getAttribute("style") ?? "");
		for (const name of KEEP_ATTRS) {
			const val = root.getAttribute(name);
			if (val !== null) next.setAttribute(name, val);
		}
		const sameFrame = REGIONS.every(
			(id) =>
				!document.getElementById(id) === !e.newDocument.getElementById(id),
		);
		if (!sameFrame || !document.getElementById("main")) return;
		// Custom FLIP + solid swap handles same-frame navigations; skip the browser's
		// ViewTransition snapshot/pseudo-element phase so Frames 0-3 aren't frozen
		e.viewTransition.ready.catch(() => {});
		e.viewTransition.skipTransition();
		let entrance = traverse ? "fade" : enter;
		// History restores land instantly; the frame only moves on forward navigations
		if (!traverse && !reducedMotion() && !e.to.hash) {
			// The banner resizes between home and other pages; scroll-only moves are quicker
			const banner =
				root.classList.contains("is-home") !==
				next.classList.contains("is-home");
			flip = {
				before: measure(),
				from: scrollY,
				travel: travelFor(scrollY),
				duration: ms(banner ? "--duration-frame" : "--duration-page"),
				sidebarWasHidden: isSidebarHidden(),
			};
			next.setAttribute("data-frame-move", "");
			// A sliding frame carries the motion; content without a direction swaps in solid
			if (!enter && (banner || flip.travel > 0)) entrance = "fade";
		}
		e.swap = () => swapRegions(e.newDocument, entrance);
	});

	document.addEventListener("astro:after-swap", () => {
		syncSidebarInert();
		// Scroll-driven states settle before the frame is measured
		document.dispatchEvent(new Event("router:scrolled"));
		if (flip) {
			moveFrame(
				flip.before,
				flip.from - scrollY,
				flip.travel,
				flip.duration,
				flip.sidebarWasHidden,
			);
			markFrameMove(flip.duration, releaseNavbar);
		} else {
			releaseNavbar();
		}
		setNavigating(false);
		flip = undefined;
	});
}
