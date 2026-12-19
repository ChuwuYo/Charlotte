// Navbar float panels: single lifecycle coordinator for toggle, click-outside, Escape, and exclusivity

export type PanelController = {
	contains: (target: Node) => boolean;
	close: (restoreFocus?: boolean) => void;
};

type TogglePanelConfig = {
	id: string;
	toggle: string;
	keep: string[];
	focusReturn: () => HTMLElement | null;
};

const isVisible = (el: HTMLElement | null): el is HTMLElement =>
	!!el && (el.checkVisibility?.() ?? el.getClientRects().length > 0);

const TOGGLE_PANELS: TogglePanelConfig[] = [
	{
		id: "display-setting",
		toggle: "display-settings-switch",
		keep: ["display-setting", "display-settings-switch"],
		focusReturn: () => {
			const btn = document.getElementById("display-settings-switch");
			return isVisible(btn)
				? btn
				: document.querySelector<HTMLElement>("#navbar a");
		},
	},
	{
		id: "nav-menu-panel",
		toggle: "nav-menu-switch",
		keep: ["nav-menu-panel", "nav-menu-switch"],
		focusReturn: () => {
			const menuBtn = document.getElementById("nav-menu-switch");
			return isVisible(menuBtn)
				? menuBtn
				: document.querySelector<HTMLElement>("#navbar a");
		},
	},
];

const controllers: PanelController[] = [];

export function registerPanel(controller: PanelController): PanelController {
	controllers.push(controller);
	return controller;
}

// Close a toggle panel and keep its trigger's aria-expanded in sync; an open panel
// fires "panel:close" so its contents can reset with it
function closeTogglePanel(
	{ id, toggle, focusReturn }: TogglePanelConfig,
	restoreFocus = false,
) {
	const panel = document.getElementById(id);
	document.getElementById(toggle)?.setAttribute("aria-expanded", "false");
	if (!panel || panel.classList.contains("float-panel-closed")) return;
	const hadFocus = restoreFocus && panel.contains(document.activeElement);
	panel.classList.add("float-panel-closed");
	panel.dispatchEvent(new Event("panel:close"));
	if (hadFocus) focusReturn()?.focus();
}

export function closePanels(
	restoreFocus = false,
	except?: PanelController,
): void {
	for (const controller of controllers) {
		if (controller !== except) controller.close(restoreFocus);
	}
}

export function initPanels(): void {
	for (const panel of TOGGLE_PANELS) {
		const controller = registerPanel({
			contains: (target) =>
				panel.keep.some((k) => document.getElementById(k)?.contains(target)),
			close: (restoreFocus) => closeTogglePanel(panel, restoreFocus),
		});
		const btn = document.getElementById(panel.toggle);
		btn?.addEventListener("click", () => {
			const el = document.getElementById(panel.id);
			if (!el?.classList.contains("float-panel-closed"))
				return closeTogglePanel(panel);
			closePanels(false, controller);
			el.classList.remove("float-panel-closed");
			btn.setAttribute("aria-expanded", "true");
		});
	}

	document.addEventListener("click", (e) => {
		// During a theme ViewTransition, clicks land on <html>; don't treat that as outside-click
		if (
			e.target === document.documentElement &&
			document.documentElement.hasAttribute("data-theme-fade")
		)
			return;
		const target = e.target;
		if (!(target instanceof Node)) return;
		for (const controller of controllers) {
			if (!controller.contains(target)) controller.close(false);
		}
	});

	document.addEventListener("keydown", (e) => {
		if (e.key === "Escape" && !e.isComposing) closePanels(true);
	});

	// Close mobile menu when crossing md breakpoint where its trigger hides
	const navMenu = TOGGLE_PANELS.find((p) => p.id === "nav-menu-panel");
	if (navMenu) {
		matchMedia("(min-width: 768px)").addEventListener("change", (e) => {
			if (e.matches) closeTogglePanel(navMenu, true);
		});
	}
	// Close display settings when crossing below lg if its trigger is desktop-only (fixed themeColor)
	const displaySetting = TOGGLE_PANELS.find((p) => p.id === "display-setting");
	if (displaySetting) {
		matchMedia("(min-width: 1024px)").addEventListener("change", (e) => {
			if (e.matches) return;
			const trigger = document.getElementById(displaySetting.toggle);
			if (!isVisible(trigger)) {
				closeTogglePanel(displaySetting, true);
			}
		});
	}

	// Post page mode: search slides over the hidden buttons
	const controls = document.querySelector<HTMLElement>(
		".navbar-controls[data-post-mode]",
	);
	const buttons = controls?.querySelector<HTMLElement>(".buttons-container");
	if (controls && buttons) {
		new ResizeObserver(([entry]) => {
			controls.style.setProperty(
				"--buttons-offset",
				`${entry.borderBoxSize[0].inlineSize}px`,
			);
		}).observe(buttons);
	}
}
