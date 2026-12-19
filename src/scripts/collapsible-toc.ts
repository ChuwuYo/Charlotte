// Floating TOC button and slide-in panel on narrow screens; document listeners end with the page

import {
	afterTransition,
	prefersReducedMotion,
	readCssMs,
} from "@utils/motion-utils";

// Button shown past the banner while the panel is closed
function syncBtn() {
	const btn = document.getElementById("collapsible-toc-btn");
	if (!btn) return;
	const root = document.documentElement;
	const open = document
		.getElementById("collapsible-toc-panel")
		?.classList.contains("open");
	const hide = !root.hasAttribute("data-past-banner") || !!open;
	if (btn.classList.contains("hide") === hide) return;
	// During a navigation the button takes its state with the new page, no slide
	const instant = root.hasAttribute("data-astro-transition");
	if (instant) btn.style.transition = "none";
	btn.classList.toggle("hide", hide);
	if (!instant) return;
	btn.getBoundingClientRect();
	btn.style.removeProperty("transition");
}

// Frame listener: after a swap the scroll state settles before the new page
// is captured, so a restored deep position shows the button without waiting
// for page-load
export function initCollapsibleTocButton(): void {
	document.addEventListener("past-banner", syncBtn);
}

export function initCollapsibleToc(signal: AbortSignal): void {
	const btn = document.getElementById("collapsible-toc-btn");
	const panel = document.getElementById("collapsible-toc-panel");
	if (!btn || !panel) return;
	const trigger = btn.querySelector<HTMLButtonElement>("button");
	const toc = panel.querySelector<HTMLElement & { update?: () => void }>(
		"table-of-contents",
	);

	const isOpen = () => panel.classList.contains("open");
	let cancelSettle: (() => void) | undefined;

	signal.addEventListener("abort", () => {
		cancelSettle?.();
		cancelSettle = undefined;
	});

	const setOpen = (open: boolean, restoreFocus = false) => {
		const hadFocus =
			!open && restoreFocus && panel.contains(document.activeElement);
		cancelSettle?.();
		cancelSettle = undefined;
		panel.classList.toggle("open", open);
		trigger?.setAttribute("aria-expanded", String(open));
		syncBtn();
		if (open) {
			if (prefersReducedMotion()) {
				requestAnimationFrame(() => {
					if (isOpen()) toc?.update?.();
				});
			} else {
				const fallbackMs = readCssMs("--duration-page", 300) + 60;
				cancelSettle = afterTransition(panel, "transform", fallbackMs, () => {
					cancelSettle = undefined;
					if (isOpen()) toc?.update?.();
				});
			}
		}
		if (hadFocus && !btn.classList.contains("hide")) trigger?.focus();
	};

	syncBtn();

	btn.addEventListener("click", () => setOpen(!isOpen()));
	document
		.getElementById("collapsible-toc-close")
		?.addEventListener("click", () => setOpen(false, true));
	panel.addEventListener("click", (e) => {
		if ((e.target as Element).closest("a")) setOpen(false);
	});
	// Tap outside only closes; capture swallows it. Scroll gestures fire no click
	document.addEventListener(
		"click",
		(e) => {
			if (
				!isOpen() ||
				!(panel.checkVisibility?.() ?? panel.getClientRects().length > 0)
			)
				return;
			if (panel.contains(e.target as Node)) return;
			e.preventDefault();
			e.stopPropagation();
			setOpen(false);
		},
		{ capture: true, signal },
	);
	document.addEventListener(
		"keydown",
		(e) => {
			if (e.key === "Escape" && isOpen()) setOpen(false, true);
		},
		{ signal },
	);
}
