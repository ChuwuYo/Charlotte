// Theme switcher: click cycle, hover/focus panel, ViewTransition click routing, and cross-tab sync
import { AUTO_MODE, DARK_MODE, LIGHT_MODE } from "@constants/constants";
import {
	applyThemeToDocument,
	getStoredTheme,
	onStoredSetting,
	setTheme,
} from "@utils/setting-utils";
import type { LIGHT_DARK_MODE } from "@/types/config";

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

	// Release the hover lock after 2 frames so ::view-transition teardown and :hover settle
	document.addEventListener("theme-fade:end", () => {
		cancelAnimationFrame(releaseFrame);
		releaseFrame = requestAnimationFrame(() => {
			releaseFrame = requestAnimationFrame(() => {
				if (!document.documentElement.hasAttribute("data-theme-fade"))
					delete wrapper.dataset.keepOpen;
			});
		});
	});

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

	document.addEventListener("keydown", (e: KeyboardEvent) => {
		if (e.key !== "Escape") return;
		const activeInWrapper = wrapper.contains(document.activeElement);
		if (
			!activeInWrapper &&
			!wrapper.matches(":hover") &&
			!wrapper.hasAttribute("data-keep-open")
		)
			return;
		wrapper.dataset.dismissed = "";
		delete wrapper.dataset.keepOpen;
		if (panel?.contains(document.activeElement)) {
			switchBtn?.focus();
		}
	});

	document.addEventListener("panels:close", () => {
		cancelAnimationFrame(releaseFrame);
		if (
			wrapper.hasAttribute("data-keep-open") ||
			wrapper.matches(":has(:focus-visible), :hover")
		)
			wrapper.dataset.dismissed = "";
		delete wrapper.dataset.keepOpen;
	});
}
