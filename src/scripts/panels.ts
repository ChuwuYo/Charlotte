// Navbar float panels: toggle buttons, click-outside close, and Escape focus return

type PanelConfig = {
	id: string;
	toggle: string | null;
	keep: string[];
	focusReturn: () => HTMLElement | null;
};

const isVisible = (el: HTMLElement | null): el is HTMLElement =>
	!!el && (el.checkVisibility?.() ?? el.getClientRects().length > 0);

const PANELS: PanelConfig[] = [
	{
		id: "display-setting",
		toggle: "display-settings-switch",
		keep: ["display-setting", "display-settings-switch"],
		focusReturn: () => document.getElementById("display-settings-switch"),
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
	{
		id: "search-panel",
		toggle: null,
		keep: ["search-panel", "search-bar", "search-switch"],
		focusReturn: () => {
			const mobileBtn = document.getElementById("search-switch");
			return isVisible(mobileBtn)
				? mobileBtn
				: document.querySelector<HTMLElement>("#search-bar input");
		},
	},
];

function closeThemePopover(): void {
	const themePanel = document.getElementById("light-dark-panel");
	if (
		typeof themePanel?.hidePopover === "function" &&
		themePanel.matches(":popover-open")
	)
		themePanel.hidePopover();
}

// Close a panel and keep its toggle's aria-expanded in sync; an open panel
// fires "panel:close" so its contents can reset with it
function close({ id, toggle, focusReturn }: PanelConfig, restoreFocus = false) {
	const panel = document.getElementById(id);
	if (toggle)
		document.getElementById(toggle)?.setAttribute("aria-expanded", "false");
	if (!panel || panel.classList.contains("float-panel-closed")) return;
	const hadFocus = restoreFocus && panel.contains(document.activeElement);
	panel.classList.add("float-panel-closed");
	panel.dispatchEvent(new Event("panel:close"));
	if (hadFocus) focusReturn()?.focus();
}

export function closePanels(restoreFocus = false): void {
	for (const panel of PANELS) close(panel, restoreFocus);
	closeThemePopover();
}

export function initPanels(): void {
	for (const panel of PANELS) {
		if (!panel.toggle) continue;
		const btn = document.getElementById(panel.toggle);
		btn?.addEventListener("click", () => {
			const el = document.getElementById(panel.id);
			if (!el?.classList.contains("float-panel-closed")) return close(panel);
			el.classList.remove("float-panel-closed");
			btn.setAttribute("aria-expanded", "true");
		});
	}

	document.addEventListener("click", (e) => {
		const target = e.target;
		if (!(target instanceof Node)) return;
		for (const panel of PANELS) {
			if (panel.keep.some((k) => document.getElementById(k)?.contains(target)))
				continue;
			close(panel);
		}
		// Keyboard activation on other buttons fires click without pointer events
		if (
			!document.getElementById("light-dark-panel")?.contains(target) &&
			!document.getElementById("scheme-switch")?.contains(target)
		)
			closeThemePopover();
	});

	document.addEventListener("keydown", (e) => {
		if (e.key === "Escape") closePanels(true);
	});

	// Close mobile menu when crossing md breakpoint where its trigger hides
	const navMenu = PANELS.find((p) => p.id === "nav-menu-panel");
	if (navMenu) {
		matchMedia("(min-width: 768px)").addEventListener("change", (e) => {
			if (e.matches) close(navMenu, true);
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
