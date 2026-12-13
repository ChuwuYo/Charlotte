// "More/Less" toggle for long sidebar widgets

export function initWidgetCollapse(): void {
	for (const widget of document.querySelectorAll<HTMLElement>(
		"widget-layout[data-is-collapsed='true']",
	)) {
		const wrapper = widget.querySelector<HTMLElement>(".collapse-wrapper");
		const toggle = widget.querySelector<HTMLButtonElement>(".collapse-toggle");
		if (!wrapper || !toggle) continue;
		// Items fully below the visible edge leave the tab order; focus can scroll the
		// wrapper and content can reflow (web fonts), so recheck on scroll, resize, and transition
		const clip = () => {
			const collapsed = wrapper.classList.contains("collapsed");
			const bottom = wrapper.getBoundingClientRect().bottom;
			for (const el of wrapper.querySelectorAll<HTMLElement>("a, button"))
				el.inert = collapsed && el.getBoundingClientRect().top >= bottom;
		};
		const set = (collapsed: boolean) => {
			wrapper.classList.toggle("collapsed", collapsed);
			toggle.setAttribute("aria-expanded", String(!collapsed));
			clip();
		};
		toggle.addEventListener("click", () =>
			set(!wrapper.classList.contains("collapsed")),
		);
		wrapper.addEventListener("transitionend", (e) => {
			if (e.target === wrapper && e.propertyName === "height") clip();
		});
		wrapper.addEventListener("scroll", clip, { passive: true });
		window.addEventListener("resize", clip, { passive: true });
		const resize = new ResizeObserver(clip);
		resize.observe(wrapper);
		for (const el of wrapper.children) resize.observe(el);
		clip();
	}
}
