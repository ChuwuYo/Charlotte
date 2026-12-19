// Display settings panel: theme hue slider, card background, and sidebar mode
import {
	applyCardBgType,
	applyHue,
	getCardBgType,
	getDefaultHue,
	getHue,
	onStoredSetting,
	pauseTransitions,
	saveHue,
	setCardBgType,
} from "@utils/setting-utils";
import {
	applySidebarMode,
	cancelSidebarTransition,
	DESKTOP_MQ,
	getSidebarMode,
	isNavigationBusy,
	isSidebarMode,
	setSidebarMode,
	syncSidebarInert,
} from "@utils/sidebar-utils";
import { siteConfig } from "@/config";

export function initDisplaySettings(): void {
	syncSidebarInert();
	const desktopMq = matchMedia(DESKTOP_MQ);
	desktopMq.addEventListener("change", () => {
		if (!desktopMq.matches && cancelSidebarTransition()) {
			document.dispatchEvent(new Event("router:scrolled"));
		}
		syncSidebarInert();
	});

	const panel = document.getElementById("display-setting");
	if (!panel) return;

	const slider = panel.querySelector<HTMLInputElement>("#hue-slider");
	const valueEl = panel.querySelector<HTMLElement>("#hue-value");
	const resetBtn = panel.querySelector<HTMLButtonElement>("#hue-reset");
	const radios = Array.from(
		panel.querySelectorAll<HTMLInputElement>('input[name="card-bg-type"]'),
	);
	const sidebarGroup = panel.querySelector<HTMLElement>("#sidebar-mode-group");
	const sidebarRadios = Array.from(
		panel.querySelectorAll<HTMLInputElement>('input[name="sidebar-mode"]'),
	);

	const defaultHue = getDefaultHue();
	let hue = getHue();
	// Last committed hue; the reset button follows it, not the value mid-drag
	let savedHue = hue;
	let cardBgType = getCardBgType();
	let sidebarMode = getSidebarMode();

	const syncResetButton = () => {
		if (!resetBtn) return;
		const isDefault = savedHue === defaultHue;
		resetBtn.classList.toggle("opacity-0", isDefault);
		resetBtn.classList.toggle("pointer-events-none", isDefault);
		resetBtn.inert = isDefault;
	};

	const syncHueUI = () => {
		if (slider) slider.value = String(hue);
		if (valueEl) valueEl.textContent = String(hue);
		syncResetButton();
	};

	const syncCardBgUI = () => {
		for (const radio of radios) {
			radio.checked = Number(radio.value) === cardBgType;
		}
	};

	const syncSidebarModeUI = () => {
		const busy = isNavigationBusy();
		if (sidebarGroup) {
			if (busy) sidebarGroup.setAttribute("aria-busy", "true");
			else sidebarGroup.removeAttribute("aria-busy");
		}
		for (const radio of sidebarRadios) {
			radio.checked = radio.value === sidebarMode;
			radio.disabled = busy;
		}
	};

	syncHueUI();
	syncCardBgUI();
	syncSidebarModeUI();

	// No transitions while dragging
	let resumeTransitions: (() => void) | undefined;
	const endDrag = () => {
		removeEventListener("pointerup", endDrag);
		removeEventListener("pointercancel", endDrag);
		removeEventListener("blur", endDrag);
		resumeTransitions?.();
		resumeTransitions = undefined;
	};
	const startDrag = (e: PointerEvent) => {
		if (e.button !== 0) return;
		if (resumeTransitions) endDrag();
		resumeTransitions = pauseTransitions();
		addEventListener("pointerup", endDrag, { once: true });
		addEventListener("pointercancel", endDrag, { once: true });
		addEventListener("blur", endDrag, { once: true });
	};
	panel.addEventListener("panel:close", endDrag);

	const commitHue = () => {
		saveHue(hue);
		savedHue = hue;
		syncResetButton();
	};

	slider?.addEventListener("pointerdown", startDrag);
	slider?.addEventListener("input", () => {
		hue = Number(slider.value);
		if (valueEl) valueEl.textContent = String(hue);
		applyHue(hue);
	});
	slider?.addEventListener("change", () => {
		hue = Number(slider.value);
		commitHue();
	});

	resetBtn?.addEventListener("click", () => {
		// Keyboard focus moves to the slider, since the button turns inert at the default hue
		if (resetBtn.matches(":focus-visible")) slider?.focus();
		hue = defaultHue;
		applyHue(hue);
		commitHue();
		syncHueUI();
	});

	for (const radio of radios) {
		radio.addEventListener("change", () => {
			if (!radio.checked) return;
			cardBgType = Number(radio.value);
			setCardBgType(cardBgType);
		});
	}

	for (const radio of sidebarRadios) {
		radio.addEventListener("change", () => {
			if (!radio.checked || !isSidebarMode(radio.value)) return;
			const next = radio.value;
			if (!setSidebarMode(next)) {
				syncSidebarModeUI();
				return;
			}
			sidebarMode = next;
			syncSidebarModeUI();
		});
	}

	document.addEventListener("router:busy", syncSidebarModeUI);
	document.addEventListener("router:idle", () => {
		if (!isNavigationBusy()) {
			applySidebarMode(sidebarMode);
		}
		syncSidebarModeUI();
	});

	// Follow changes made in another tab (skip color keys when themeColor.fixed is enabled)
	if (!siteConfig.themeColor.fixed) {
		onStoredSetting("hue", () => {
			hue = getHue();
			savedHue = hue;
			applyHue(hue);
			syncHueUI();
		});
		onStoredSetting("cardBgType", () => {
			cardBgType = getCardBgType();
			applyCardBgType(cardBgType);
			syncCardBgUI();
		});
	}
	onStoredSetting("sidebarMode", () => {
		sidebarMode = getSidebarMode();
		if (!isNavigationBusy()) {
			applySidebarMode(sidebarMode);
		}
		syncSidebarModeUI();
	});
}
