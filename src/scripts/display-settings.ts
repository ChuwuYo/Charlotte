// Display settings panel: theme hue slider, reset button, and card background radio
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

export function initDisplaySettings(): void {
	const panel = document.getElementById("display-setting");
	if (!panel) return;

	const slider = panel.querySelector<HTMLInputElement>("#hue-slider");
	const valueEl = panel.querySelector<HTMLElement>("#hue-value");
	const resetBtn = panel.querySelector<HTMLButtonElement>("#hue-reset");
	const radios = Array.from(
		panel.querySelectorAll<HTMLInputElement>('input[name="card-bg-type"]'),
	);

	const defaultHue = getDefaultHue();
	let hue = getHue();
	// Last committed hue; the reset button follows it, not the value mid-drag
	let savedHue = hue;
	let cardBgType = getCardBgType();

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

	syncHueUI();
	syncCardBgUI();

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
		if (slider) slider.value = String(hue);
		if (valueEl) valueEl.textContent = String(hue);
	});

	for (const radio of radios) {
		radio.addEventListener("change", () => {
			if (!radio.checked) return;
			cardBgType = Number(radio.value);
			setCardBgType(cardBgType);
		});
	}

	// Follow changes made in another tab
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
