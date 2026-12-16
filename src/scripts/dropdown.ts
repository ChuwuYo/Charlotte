import { closePanels } from "./panels";

// Navbar dropdowns (hover, click to pin, keyboard) and mobile menu accordion reset

function initNavDropdown(box: HTMLElement): void {
	const trigger = box.querySelector<HTMLButtonElement>(
		"[data-dropdown-trigger]",
	);
	const panel = box.querySelector<HTMLElement>("[data-dropdown-panel]");
	if (!trigger || !panel) return;
	const items = [
		...panel.querySelectorAll<HTMLElement>("[data-dropdown-item]"),
	];

	const set = (open: boolean, pinned = false) => {
		panel.classList.toggle("float-panel-closed", !open);
		box.classList.toggle("is-open", open);
		box.classList.toggle("is-pinned", open && pinned);
		trigger.setAttribute("aria-expanded", String(open));
	};
	const isOpen = () => box.classList.contains("is-open");
	const focusItem = (i: number) =>
		items[(i + items.length) % items.length]?.focus();

	trigger.addEventListener("click", () =>
		set(!box.classList.contains("is-pinned"), true),
	);

	// Hover opens for mouse only; touch taps go through click
	box.addEventListener("pointerenter", (e) => {
		if (e.pointerType === "mouse" && !box.classList.contains("is-pinned"))
			set(true);
	});
	box.addEventListener("pointerleave", (e) => {
		if (e.pointerType === "mouse" && !box.classList.contains("is-pinned"))
			set(false);
	});

	trigger.addEventListener("keydown", (e) => {
		if (e.key === "ArrowDown" || e.key === "ArrowUp") {
			e.preventDefault();
			closePanels();
			set(true, true);
			focusItem(e.key === "ArrowDown" ? 0 : -1);
		}
	});

	panel.addEventListener("keydown", (e) => {
		const i = items.indexOf(document.activeElement as HTMLElement);
		if (e.key === "ArrowDown") focusItem(i + 1);
		else if (e.key === "ArrowUp") focusItem(i - 1);
		else if (e.key === "Home") focusItem(0);
		else if (e.key === "End") focusItem(-1);
		else return;
		e.preventDefault();
	});

	box.addEventListener("keydown", (e) => {
		if (e.key === "Escape" && isOpen()) {
			set(false);
			trigger.focus();
		}
	});

	// Close when focus leaves the dropdown
	box.addEventListener("focusout", (e) => {
		if (!box.contains(e.relatedTarget as Node | null) && isOpen()) set(false);
	});

	for (const item of items) item.addEventListener("click", () => set(false));

	document.addEventListener("click", (e) => {
		if (!box.contains(e.target as Node)) set(false);
	});
	// Close on scroll-hide, Escape, navigation, or any other panel reset
	document.addEventListener("panels:close", () => set(false));
}

export function initDropdowns(): void {
	for (const box of document.querySelectorAll<HTMLElement>(
		"[data-dropdown-container]",
	))
		initNavDropdown(box);

	// Every way the mobile menu closes (navigation, Escape, outside tap) resets
	// any open <details name="nav-menu"> accordion so it reopens collapsed
	const navMenu = document.getElementById("nav-menu-panel");
	navMenu?.addEventListener("panel:close", () => {
		for (const d of navMenu.querySelectorAll<HTMLDetailsElement>(
			"details[open]",
		))
			d.open = false;
	});
	navMenu?.addEventListener("click", (e) => {
		if ((e.target as Element).closest?.("a[href]")) closePanels();
	});
}
