// Theme switcher: click cycle, hover/focus panel, ViewTransition click routing, and cross-tab sync
import { AUTO_MODE, DARK_MODE, LIGHT_MODE } from "@constants/constants";
import {
	applyThemeToDocument,
	getStoredTheme,
	onStoredSetting,
	setTheme,
} from "@utils/setting-utils";
import type { LIGHT_DARK_MODE } from "@/types/config";
import { closePanels, registerPanel } from "./panels";

const SEQ: LIGHT_DARK_MODE[] = [LIGHT_MODE, DARK_MODE, AUTO_MODE];

function isThemeMode(value: string | undefined): value is LIGHT_DARK_MODE {
	return value === LIGHT_MODE || value === DARK_MODE || value === AUTO_MODE;
}

export function initThemeSwitch(): void {
	const wrapper = document.querySelector<HTMLElement>(".theme-switch");
	if (!wrapper) return;

	const switchBtn = wrapper.querySelector<HTMLButtonElement>("#scheme-switch");
	const panel = wrapper.querySelector<HTMLElement>("#light-dark-panel");
	const radioBtns = Array.from(
		wrapper.querySelectorAll<HTMLButtonElement>(
			'[role="radio"][data-theme-option]',
		),
	);

	let mode: LIGHT_DARK_MODE = getStoredTheme();
	let releaseFrame = 0;

	const syncUI = () => {
		for (const btn of radioBtns) {
			const active = btn.dataset.themeOption === mode;
			btn.classList.toggle("current-theme-btn", active);
			btn.setAttribute("aria-checked", String(active));
		}
	};

	syncUI();

	const switchScheme = (newMode: LIGHT_DARK_MODE) => {
		if (newMode === mode && newMode === getStoredTheme()) return;
		const hadFade = document.documentElement.hasAttribute("data-theme-fade");
		const hovered = wrapper.matches(":hover");
		// Keep the hover panel steady while ::view-transition temporarily steals :hover
		if (hovered) wrapper.dataset.keepOpen = "";
		mode = newMode;
		syncUI();
		setTheme(newMode);
		if (document.documentElement.hasAttribute("data-theme-fade")) {
			cancelAnimationFrame(releaseFrame);
		} else if (!hadFade && hovered) {
			cancelAnimationFrame(releaseFrame);
			delete wrapper.dataset.keepOpen;
		}
	};

	switchBtn?.addEventListener("click", () => {
		switchScheme(SEQ[(SEQ.indexOf(mode) + 1) % SEQ.length]);
	});

	for (const btn of radioBtns) {
		btn.addEventListener("click", () => {
			const next = btn.dataset.themeOption;
			if (isThemeMode(next)) switchScheme(next);
		});
	}

	wrapper.addEventListener("focusout", (e) => {
		if (!wrapper.contains(e.relatedTarget as Node | null))
			delete wrapper.dataset.dismissed;
	});
	wrapper.addEventListener("mouseleave", () => {
		delete wrapper.dataset.dismissed;
	});

	// Follow the system scheme while in auto mode
	matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => {
		applyThemeToDocument(mode);
	});

	// Follow a switch made in another tab
	onStoredSetting("theme", () => {
		mode = getStoredTheme();
		syncUI();
		applyThemeToDocument(mode);
	});

	// After ::view-transition teardown settles (2 frames), release keepOpen and
	// drop any mid-fade data-dismissed if pointer/focus has already left
	const scheduleSettle = () => {
		cancelAnimationFrame(releaseFrame);
		releaseFrame = requestAnimationFrame(() => {
			releaseFrame = requestAnimationFrame(() => {
				if (!document.documentElement.hasAttribute("data-theme-fade")) {
					delete wrapper.dataset.keepOpen;
					if (!wrapper.matches(":has(:focus-visible), :hover"))
						delete wrapper.dataset.dismissed;
				}
			});
		});
	};
	document.addEventListener("theme-fade:end", scheduleSettle);

	// During a root ViewTransition, clicks fall through to <html>; route hits on our controls
	document.addEventListener(
		"click",
		(e: MouseEvent) => {
			if (
				e.target !== document.documentElement ||
				!document.documentElement.hasAttribute("data-theme-fade")
			)
				return;
			const hit = (el: HTMLElement | null): el is HTMLElement => {
				if (!el) return false;
				if (
					el.checkVisibility &&
					!el.checkVisibility({
						visibilityProperty: true,
						opacityProperty: true,
					})
				)
					return false;
				const style = getComputedStyle(el);
				if (style.visibility === "hidden" || style.pointerEvents === "none")
					return false;
				const rect = el.getBoundingClientRect();
				return (
					rect.width > 0 &&
					rect.height > 0 &&
					e.clientX >= rect.left &&
					e.clientX <= rect.right &&
					e.clientY >= rect.top &&
					e.clientY <= rect.bottom
				);
			};
			if (hit(switchBtn)) {
				e.stopImmediatePropagation();
				switchBtn.click();
				return;
			}
			if (panel && getComputedStyle(panel).visibility !== "hidden") {
				for (const btn of radioBtns) {
					if (hit(btn)) {
						e.stopImmediatePropagation();
						btn.click();
						return;
					}
				}
			}
		},
		true,
	);

	const controller = registerPanel({
		contains: (target) => wrapper.contains(target),
		close: (restoreFocus = false) => {
			cancelAnimationFrame(releaseFrame);
			const hadKeepOpen = wrapper.hasAttribute("data-keep-open");
			const matched = wrapper.matches(":has(:focus-visible), :hover");
			const activeReveal = matched || hadKeepOpen;
			const hadFocus =
				restoreFocus &&
				activeReveal &&
				Boolean(panel?.contains(document.activeElement));
			if (activeReveal) wrapper.dataset.dismissed = "";
			delete wrapper.dataset.keepOpen;
			// If dismissed while ::view-transition stole :hover, settle once teardown finishes
			if (hadKeepOpen && !matched) scheduleSettle();
			if (hadFocus) switchBtn?.focus();
		},
	});

	const hasVisiblePanel = () => Boolean(panel?.getClientRects().length);
	wrapper.addEventListener("pointerenter", (e) => {
		if (
			e.pointerType === "mouse" &&
			!wrapper.hasAttribute("data-dismissed") &&
			hasVisiblePanel()
		)
			closePanels(false, controller);
	});
	wrapper.addEventListener("focusin", () => {
		if (
			!wrapper.hasAttribute("data-dismissed") &&
			wrapper.matches(":has(:focus-visible)") &&
			hasVisiblePanel()
		)
			closePanels(false, controller);
	});
}
