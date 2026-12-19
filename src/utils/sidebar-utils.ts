// Desktop sidebar visibility mode (show / home / hide), transition choreography,
// scroll anchoring, and inert focus rescue

import { prefersReducedMotion, readCssMs } from "@utils/motion-utils";
import { navbarHidden } from "@utils/navbar-utils";

const root = () => document.documentElement;

export const DESKTOP_MQ = "(width >= 1024px)";
// Extra buffer above --duration-page in case transitionend does not fire
const SIDEBAR_TRANSITION_BUFFER_MS = 180;

export const SIDEBAR_MODE = {
	SHOW: "show",
	HOME: "home",
	HIDE: "hide",
} as const;
export type SidebarMode = (typeof SIDEBAR_MODE)[keyof typeof SIDEBAR_MODE];

export function isSidebarMode(value: string | null): value is SidebarMode {
	return (
		value === SIDEBAR_MODE.SHOW ||
		value === SIDEBAR_MODE.HOME ||
		value === SIDEBAR_MODE.HIDE
	);
}

export function isNavigationBusy(): boolean {
	const r = root();
	return r.hasAttribute("data-navigating") || r.hasAttribute("data-frame-move");
}

// Invalid values fall back to show, as in HeadScript
export function getSidebarMode(): SidebarMode {
	try {
		const stored = localStorage.getItem("sidebarMode");
		return isSidebarMode(stored) ? stored : SIDEBAR_MODE.SHOW;
	} catch {
		return SIDEBAR_MODE.SHOW;
	}
}

function getAppliedSidebarMode(): SidebarMode {
	const attr = root().dataset.sidebarMode ?? null;
	return isSidebarMode(attr) ? attr : SIDEBAR_MODE.SHOW;
}

export function isSidebarHidden(
	mode: SidebarMode = getAppliedSidebarMode(),
): boolean {
	return (
		mode === SIDEBAR_MODE.HIDE ||
		(mode === SIDEBAR_MODE.HOME && !root().classList.contains("is-home"))
	);
}

// --- Scroll anchor controller ---

const ANCHOR_SELECTORS = [
	"#main .custom-md > :not(section), #main .custom-md section > :not(section)",
	"#post-container > *",
	"#content-wrapper > * > *",
	"#content-wrapper > *",
];

interface ScrollAnchor {
	el: Element;
	top: number;
}

function captureAnchor(): ScrollAnchor | null {
	if (window.scrollY <= 0) return null;
	for (const selector of ANCHOR_SELECTORS) {
		for (const el of document.querySelectorAll(selector)) {
			const rect = el.getBoundingClientRect();
			if (rect.height > 0 && rect.bottom > 0 && rect.top < window.innerHeight) {
				return { el, top: rect.top };
			}
		}
	}
	return null;
}

const SCROLL_NAV_KEYS = new Set([
	"ArrowDown",
	"ArrowUp",
	"PageDown",
	"PageUp",
	"Home",
	"End",
	" ",
]);

function createScrollAnchorController() {
	let raf = 0;
	let anchor: ScrollAnchor | null = null;
	let expectedScrollY = 0;
	let detachUserScroll: (() => void) | undefined;

	const stop = () => {
		cancelAnimationFrame(raf);
		raf = 0;
		detachUserScroll?.();
		detachUserScroll = undefined;
		anchor = null;
	};

	const settle = () => {
		if (
			!anchor?.el.isConnected ||
			Math.abs(window.scrollY - expectedScrollY) > 1.5
		) {
			return;
		}
		const delta = anchor.el.getBoundingClientRect().top - anchor.top;
		if (Math.abs(delta) > 0.5) {
			window.scrollBy({ top: delta, behavior: "instant" });
			expectedScrollY = window.scrollY;
		}
	};

	const start = (nextAnchor: ScrollAnchor | null) => {
		stop();
		anchor = nextAnchor;
		expectedScrollY = window.scrollY;
		if (!anchor) return;

		const onKey = (e: KeyboardEvent) => {
			if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
			const target = e.target instanceof Element ? e.target : null;
			if (
				target?.closest(
					"input, textarea, select, button, [contenteditable], [role='radio']",
				)
			) {
				return;
			}
			if (SCROLL_NAV_KEYS.has(e.key)) stop();
		};
		const scrollbar = document.getElementById("page-scrollbar");
		addEventListener("wheel", stop, { passive: true, once: true });
		addEventListener("touchstart", stop, { passive: true, once: true });
		scrollbar?.addEventListener("pointerdown", stop, {
			passive: true,
			once: true,
		});
		addEventListener("keydown", onKey, { passive: true });
		detachUserScroll = () => {
			removeEventListener("wheel", stop);
			removeEventListener("touchstart", stop);
			scrollbar?.removeEventListener("pointerdown", stop);
			removeEventListener("keydown", onKey);
		};

		const tick = () => {
			if (
				!anchor?.el.isConnected ||
				Math.abs(window.scrollY - expectedScrollY) > 1.5
			) {
				stop();
				return;
			}
			settle();
			raf = requestAnimationFrame(tick);
		};
		raf = requestAnimationFrame(tick);
	};

	return {
		isActive: () => raf !== 0,
		current: () => (anchor?.el.isConnected ? anchor : null),
		start,
		settle,
		stop,
	};
}

const scrollAnchor = createScrollAnchorController();

// --- Focus rescue & inert state ---

function isFocusableTarget(el: HTMLElement | null): el is HTMLElement {
	return (
		!!el &&
		!el.closest(".navbar-hidden") &&
		el.getClientRects().length > 0 &&
		getComputedStyle(el).visibility === "visible"
	);
}

export function syncSidebarInert(): void {
	const sidebar = document.getElementById("sidebar");
	if (!sidebar) return;
	const shouldBeInert = isSidebarHidden() && matchMedia(DESKTOP_MQ).matches;
	if (shouldBeInert && sidebar.contains(document.activeElement)) {
		const displayBtn = document.getElementById("display-settings-switch");
		// On post pages with hideButtonsOnPostPage, navbar buttons fade to visibility:hidden after 100ms
		const displayBtnHidingOnPost =
			root().classList.contains("is-post") &&
			!!displayBtn?.closest(".navbar-controls[data-post-mode]");
		const navbarFallback = navbarHidden()
			? undefined
			: !displayBtnHidingOnPost && isFocusableTarget(displayBtn)
				? displayBtn
				: Array.from(document.querySelectorAll<HTMLElement>("#navbar a")).find(
						isFocusableTarget,
					);
		if (navbarFallback) {
			navbarFallback.focus({ preventScroll: true });
		} else {
			// Navbar is scrolled out of view or has no visible link: rescue focus to visible main content
			const main = document.getElementById("main");
			if (main) {
				if (!main.hasAttribute("tabindex")) main.tabIndex = -1;
				main.focus({ preventScroll: true });
			}
		}
	}
	sidebar.inert = shouldBeInert;
}

// --- Transition orchestration ---

let transitionTimer = 0;
let detachTransitionEnd: (() => void) | undefined;

function clearTransitionListeners(): void {
	clearTimeout(transitionTimer);
	transitionTimer = 0;
	detachTransitionEnd?.();
	detachTransitionEnd = undefined;
}

export function cancelSidebarTransition(options?: {
	settleScroll?: boolean;
}): boolean {
	const wasActive =
		transitionTimer !== 0 ||
		scrollAnchor.isActive() ||
		detachTransitionEnd !== undefined ||
		root().hasAttribute("data-sidebar-transition");
	clearTransitionListeners();
	delete root().dataset.sidebarTransition;
	// Align scroll against the snapped final column width before dropping the anchor
	if (wasActive && options?.settleScroll !== false) {
		scrollAnchor.settle();
	}
	scrollAnchor.stop();
	return wasActive;
}

export function applySidebarMode(
	mode: SidebarMode,
	options?: { animate?: boolean },
): void {
	const r = root();
	if (r.dataset.sidebarMode === mode) {
		syncSidebarInert();
		return;
	}
	const wasHidden = isSidebarHidden();
	const willBeHidden = isSidebarHidden(mode);
	// Mode changed without altering sidebar visibility on this page (e.g. show <-> home on home)
	if (wasHidden === willBeHidden) {
		r.dataset.sidebarMode = mode;
		syncSidebarInert();
		return;
	}

	const shouldAnimate =
		Boolean(options?.animate) &&
		matchMedia(DESKTOP_MQ).matches &&
		!prefersReducedMotion() &&
		!r.hasAttribute("data-no-transition");
	// Reuse the pinned anchor on mid-flight reversals so the same paragraph stays put
	const anchor = scrollAnchor.current() ?? captureAnchor();

	if (!shouldAnimate) {
		cancelSidebarTransition({ settleScroll: false });
		r.dataset.sidebarMode = mode;
		syncSidebarInert();
		if (anchor) {
			const delta = anchor.el.getBoundingClientRect().top - anchor.top;
			if (Math.abs(delta) > 0.5) {
				window.scrollBy({ top: delta, behavior: "instant" });
			}
		}
		document.dispatchEvent(new Event("router:scrolled"));
		return;
	}

	const reversing = r.hasAttribute("data-sidebar-transition");
	clearTransitionListeners();
	r.dataset.sidebarTransition = reversing ? "reverse" : "";
	r.dataset.sidebarMode = mode;
	syncSidebarInert();
	scrollAnchor.start(anchor);

	const finish = () => {
		clearTransitionListeners();
		delete r.dataset.sidebarTransition;
		scrollAnchor.settle();
		scrollAnchor.stop();
		document.dispatchEvent(new Event("router:scrolled"));
	};

	const mainGrid = document.getElementById("main-grid");
	const sidebar = document.getElementById("sidebar");
	let gridDone = !mainGrid;
	// On Show (including mid-flight Hide -> Show reversals), wait for both grid and sidebar translate
	let sidebarDone = willBeHidden || !sidebar;
	const onGridEnd = (e: TransitionEvent) => {
		if (e.target === mainGrid && e.propertyName === "grid-template-columns") {
			gridDone = true;
			if (sidebarDone) finish();
		}
	};
	const onSidebarEnd = (e: TransitionEvent) => {
		if (e.target === sidebar && e.propertyName === "translate") {
			sidebarDone = true;
			if (gridDone) finish();
		}
	};
	mainGrid?.addEventListener("transitionend", onGridEnd);
	mainGrid?.addEventListener("transitioncancel", onGridEnd);
	if (!sidebarDone) {
		sidebar?.addEventListener("transitionend", onSidebarEnd);
		sidebar?.addEventListener("transitioncancel", onSidebarEnd);
	}
	detachTransitionEnd = () => {
		mainGrid?.removeEventListener("transitionend", onGridEnd);
		mainGrid?.removeEventListener("transitioncancel", onGridEnd);
		sidebar?.removeEventListener("transitionend", onSidebarEnd);
		sidebar?.removeEventListener("transitioncancel", onSidebarEnd);
	};
	const fallbackMs =
		readCssMs("--duration-page", 300) + SIDEBAR_TRANSITION_BUFFER_MS;
	transitionTimer = window.setTimeout(finish, fallbackMs);
}

export function setSidebarMode(mode: SidebarMode): boolean {
	if (isNavigationBusy()) return false;
	try {
		localStorage.setItem("sidebarMode", mode);
	} catch {}
	applySidebarMode(mode, { animate: true });
	return true;
}
