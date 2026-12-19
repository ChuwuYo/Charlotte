import { AUTO_MODE, DARK_MODE, LIGHT_MODE } from "@constants/constants.ts";
import { holdNavbar } from "@utils/navbar-utils";
import { siteConfig } from "@/config";
import type { LIGHT_DARK_MODE } from "@/types/config";

const root = () => document.documentElement;

// Turn transitions off; returns a function that turns them back on. Pauses
// can overlap (drag, theme fade, system scheme change); each resumes once
// and transitions return when the last one does
let pauses = 0;
export function pauseTransitions(): () => void {
	const cancelled = pauses === 0 && cancelSidebarTransition();
	pauses++;
	root().dataset.noTransition = "";
	if (cancelled) document.dispatchEvent(new Event("router:scrolled"));
	let paused = true;
	return () => {
		if (!paused) return;
		paused = false;
		if (--pauses === 0) delete root().dataset.noTransition;
	};
}

// Run fn with transitions off for two frames, so color swaps don't animate
function withoutTransitions(fn: () => void): void {
	const resume = pauseTransitions();
	fn();
	requestAnimationFrame(() => requestAnimationFrame(resume));
}

export function getDefaultHue(): number {
	return siteConfig.themeColor.hue;
}

// Parsed the same way in HeadScript
export function getHue(): number {
	// Whole degrees 0–360, as the slider stores them
	const stored = localStorage.getItem("hue") ?? "";
	return /^\d{1,3}$/.test(stored) && Number(stored) <= 360
		? Number(stored)
		: getDefaultHue();
}

let pendingHue: number | null = null;

// Apply --hue at most once per frame
export function applyHue(hue: number): void {
	if (pendingHue === null) {
		requestAnimationFrame(() => {
			if (pendingHue !== null)
				root().style.setProperty("--hue", String(pendingHue));
			pendingHue = null;
		});
	}
	pendingHue = hue;
}

export function saveHue(hue: number): void {
	localStorage.setItem("hue", String(hue));
}

function isDark(theme: LIGHT_DARK_MODE): boolean {
	return (
		theme === DARK_MODE ||
		(theme === AUTO_MODE &&
			window.matchMedia("(prefers-color-scheme: dark)").matches)
	);
}

export function applyThemeToDocument(theme: LIGHT_DARK_MODE): void {
	const dark = isDark(theme);
	root().dataset.themeMode = theme;
	withoutTransitions(() => root().classList.toggle("dark", dark));
}

let fadeId = 0;
// Target of a crossfade whose class change has not run yet
let pendingDark: boolean | undefined;
let activeTransition: ViewTransition | undefined;

// User switch: one whole-page crossfade (View Transitions); instant when
// unsupported, with reduced motion, during a ClientRouter navigation, or on rapid clicks
export function setTheme(theme: LIGHT_DARK_MODE): void {
	localStorage.setItem("theme", theme);
	const r = root();
	r.dataset.themeMode = theme;
	const dark = isDark(theme);
	if (dark === (pendingDark ?? r.classList.contains("dark"))) return;
	if (
		activeTransition ||
		typeof document.startViewTransition !== "function" ||
		matchMedia("(prefers-reduced-motion: reduce)").matches ||
		r.hasAttribute("data-astro-transition") // ClientRouter navigating
	) {
		if (activeTransition) {
			++fadeId;
			activeTransition.skipTransition();
			activeTransition = undefined;
			delete r.dataset.themeFade;
			r.style.removeProperty("cursor");
			document.dispatchEvent(new Event("theme-fade:end"));
		}
		pendingDark = undefined;
		applyThemeToDocument(theme);
		return;
	}

	const id = ++fadeId;
	pendingDark = dark;
	const resumeTransitions = pauseTransitions();
	r.dataset.themeFade = "";
	// The snapshot overlay hit-tests as <html>; keep the hovered element's cursor
	const hovered = [...document.querySelectorAll(":hover")].pop();
	if (hovered) r.style.cursor = getComputedStyle(hovered).cursor;
	// Keep a stuck navbar in place in the snapshots (see holdNavbar)
	const releaseNavbar = holdNavbar();
	const vt = document.startViewTransition(() => {
		if (id !== fadeId) return;
		// Latest stored theme: a switch made before this callback runs wins
		r.classList.toggle("dark", isDark(getStoredTheme()));
	});
	activeTransition = vt;
	vt.ready.catch(() => {});
	vt.finished
		.catch(() => {})
		.finally(() => {
			releaseNavbar();
			resumeTransitions();
			if (id !== fadeId) return; // a newer switch owns the flags
			activeTransition = undefined;
			pendingDark = undefined;
			delete r.dataset.themeFade;
			r.style.removeProperty("cursor");
			document.dispatchEvent(new Event("theme-fade:end"));
		});
}

// Invalid values fall back to the default, as in HeadScript
export function getStoredTheme(): LIGHT_DARK_MODE {
	const stored = localStorage.getItem("theme");
	if (stored === LIGHT_MODE || stored === DARK_MODE || stored === AUTO_MODE)
		return stored;
	return siteConfig.defaultTheme;
}

export const CARD_BG_TYPE = {
	WHITE: 0,
	THEMED: 1,
} as const;

// Anything but the themed value means white, as in HeadScript
export function getCardBgType(): number {
	return localStorage.getItem("cardBgType") === String(CARD_BG_TYPE.THEMED)
		? CARD_BG_TYPE.THEMED
		: CARD_BG_TYPE.WHITE;
}

export function setCardBgType(type: number): void {
	localStorage.setItem("cardBgType", String(type));
	applyCardBgType(type);
}

export function applyCardBgType(type: number): void {
	withoutTransitions(() =>
		root().style.setProperty(
			"--card-bg",
			type === CARD_BG_TYPE.THEMED
				? "var(--card-bg-themed)"
				: "var(--card-bg-original)",
		),
	);
}

export function isNavigationBusy(): boolean {
	const r = root();
	return r.hasAttribute("data-navigating") || r.hasAttribute("data-frame-move");
}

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

const ANCHOR_SELECTORS = [
	"#main .custom-md > :not(section), #main .custom-md section > :not(section)",
	"#post-container > *",
	"#content-wrapper > * > *",
	"#content-wrapper > *",
];

function captureSidebarAnchor(): { el: Element; top: number } | null {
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

export const DESKTOP_MQ = "(width >= 1024px)";
const REDUCED_MOTION_MQ = "(prefers-reduced-motion: reduce)";
// Generous fallback timeout in case transitionend does not fire (e.g. unsupported grid interpolation or heavy frame)
const SIDEBAR_TRANSITION_FALLBACK_MS = 480;

let sidebarTimer = 0;
let sidebarRaf = 0;
let sidebarAnchor: { el: Element; top: number } | null = null;
let sidebarExpectedScrollY = 0;
let detachUserScroll: (() => void) | undefined;
let detachTransitionEnd: (() => void) | undefined;

function stopSidebarAnchor(): void {
	cancelAnimationFrame(sidebarRaf);
	sidebarRaf = 0;
	detachUserScroll?.();
	detachUserScroll = undefined;
	sidebarAnchor = null;
}

function settleSidebarAnchor(): void {
	if (
		!sidebarAnchor?.el.isConnected ||
		Math.abs(window.scrollY - sidebarExpectedScrollY) > 1.5
	) {
		return;
	}
	const delta =
		sidebarAnchor.el.getBoundingClientRect().top - sidebarAnchor.top;
	if (Math.abs(delta) > 0.5) {
		window.scrollBy({ top: delta, behavior: "instant" });
		sidebarExpectedScrollY = window.scrollY;
	}
}

function isFocusableTarget(el: HTMLElement | null): el is HTMLElement {
	return (
		!!el &&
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
		const fallback =
			!displayBtnHidingOnPost && isFocusableTarget(displayBtn)
				? displayBtn
				: Array.from(document.querySelectorAll<HTMLElement>("#navbar a")).find(
						isFocusableTarget,
					);
		fallback?.focus({ preventScroll: true });
	}
	sidebar.inert = shouldBeInert;
}

export function cancelSidebarTransition(options?: {
	settleScroll?: boolean;
}): boolean {
	const wasActive =
		sidebarTimer !== 0 ||
		sidebarRaf !== 0 ||
		detachTransitionEnd !== undefined ||
		root().hasAttribute("data-sidebar-transition");
	clearTimeout(sidebarTimer);
	sidebarTimer = 0;
	detachTransitionEnd?.();
	detachTransitionEnd = undefined;
	delete root().dataset.sidebarTransition;
	// Align scroll against the snapped final column width before dropping the anchor
	if (wasActive && options?.settleScroll !== false) {
		settleSidebarAnchor();
	}
	stopSidebarAnchor();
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
		!matchMedia(REDUCED_MOTION_MQ).matches &&
		!r.hasAttribute("data-no-transition");
	// Reuse the pinned anchor on mid-flight reversals so the same paragraph stays put
	const anchor = sidebarAnchor?.el.isConnected
		? sidebarAnchor
		: captureSidebarAnchor();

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
	clearTimeout(sidebarTimer);
	sidebarTimer = 0;
	detachTransitionEnd?.();
	detachTransitionEnd = undefined;
	stopSidebarAnchor();
	sidebarAnchor = anchor;

	r.dataset.sidebarTransition = reversing ? "reverse" : "";
	r.dataset.sidebarMode = mode;
	syncSidebarInert();

	sidebarExpectedScrollY = window.scrollY;
	if (sidebarAnchor) {
		const cancelOnUserScroll = () => stopSidebarAnchor();
		const onKey = (e: KeyboardEvent) => {
			if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
			const target = e.target instanceof Element ? e.target : null;
			if (
				target?.closest(
					"input, textarea, select, button, [contenteditable], [role='radio']",
				)
			)
				return;
			if (
				e.key === "ArrowDown" ||
				e.key === "ArrowUp" ||
				e.key === "PageDown" ||
				e.key === "PageUp" ||
				e.key === "Home" ||
				e.key === "End" ||
				e.key === " "
			) {
				stopSidebarAnchor();
			}
		};
		const scrollbar = document.getElementById("page-scrollbar");
		addEventListener("wheel", cancelOnUserScroll, {
			passive: true,
			once: true,
		});
		addEventListener("touchstart", cancelOnUserScroll, {
			passive: true,
			once: true,
		});
		scrollbar?.addEventListener("pointerdown", cancelOnUserScroll, {
			passive: true,
			once: true,
		});
		addEventListener("keydown", onKey, { passive: true });
		detachUserScroll = () => {
			removeEventListener("wheel", cancelOnUserScroll);
			removeEventListener("touchstart", cancelOnUserScroll);
			scrollbar?.removeEventListener("pointerdown", cancelOnUserScroll);
			removeEventListener("keydown", onKey);
		};
		const tick = () => {
			if (!sidebarAnchor?.el.isConnected) {
				stopSidebarAnchor();
				return;
			}
			// Detect native scrollbar drag or any external scroll change
			if (Math.abs(window.scrollY - sidebarExpectedScrollY) > 1.5) {
				stopSidebarAnchor();
				return;
			}
			settleSidebarAnchor();
			sidebarRaf = requestAnimationFrame(tick);
		};
		sidebarRaf = requestAnimationFrame(tick);
	}

	const finish = () => {
		clearTimeout(sidebarTimer);
		sidebarTimer = 0;
		detachTransitionEnd?.();
		detachTransitionEnd = undefined;
		delete r.dataset.sidebarTransition;
		settleSidebarAnchor();
		stopSidebarAnchor();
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
	if (!sidebarDone) sidebar?.addEventListener("transitionend", onSidebarEnd);
	detachTransitionEnd = () => {
		mainGrid?.removeEventListener("transitionend", onGridEnd);
		sidebar?.removeEventListener("transitionend", onSidebarEnd);
	};
	sidebarTimer = window.setTimeout(finish, SIDEBAR_TRANSITION_FALLBACK_MS);
}

export function setSidebarMode(mode: SidebarMode): boolean {
	if (isNavigationBusy()) return false;
	try {
		localStorage.setItem("sidebarMode", mode);
	} catch {}
	applySidebarMode(mode, { animate: true });
	return true;
}

// Settings saved in another tab; key is null when storage was cleared
export function onStoredSetting(key: string, apply: () => void): () => void {
	const listener = (e: StorageEvent) => {
		if (e.storageArea === localStorage && (e.key === key || e.key === null))
			apply();
	};
	addEventListener("storage", listener);
	return () => removeEventListener("storage", listener);
}
