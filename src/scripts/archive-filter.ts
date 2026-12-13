// Client-side URL query filter for static /archive/ page (?tag=, ?category=, ?uncategorized=)

function applyArchiveFilter(): void {
	const panel = document.querySelector<HTMLElement>("[data-archive-panel]");
	if (!panel) return;

	const params = new URLSearchParams(window.location.search);
	const tags = params
		.getAll("tag")
		.map((t) => t.trim())
		.filter(Boolean);
	const categories = params
		.getAll("category")
		.map((c) => c.trim())
		.filter(Boolean);
	const uncategorized = params.get("uncategorized")?.trim();

	const hasFilter =
		tags.length > 0 || categories.length > 0 || Boolean(uncategorized);
	const singular = panel.dataset.postSingular ?? "";
	const plural = panel.dataset.postPlural ?? "";

	for (const group of panel.querySelectorAll<HTMLElement>(
		"[data-archive-group]",
	)) {
		let visible = 0;
		for (const post of group.querySelectorAll<HTMLElement>(
			"[data-archive-post]",
		)) {
			let show = true;
			if (hasFilter) {
				if (tags.length > 0) {
					let postTags: string[] = [];
					try {
						const parsed = JSON.parse(post.dataset.tags ?? "[]");
						if (Array.isArray(parsed)) postTags = parsed;
					} catch {
						postTags = [];
					}
					if (!postTags.some((t) => tags.includes(t))) show = false;
				}
				const category = post.dataset.category ?? "";
				if (show && categories.length > 0) {
					if (!category || !categories.includes(category)) show = false;
				}
				if (show && uncategorized) {
					if (category) show = false;
				}
			}
			post.hidden = !show;
			if (show) visible++;
		}

		group.hidden = visible === 0;
		const countEl = group.querySelector<HTMLElement>("[data-archive-count]");
		if (countEl) {
			countEl.textContent = `${visible} ${visible === 1 ? singular : plural}`;
		}
	}

	panel.style.removeProperty("visibility");
}

export function initArchiveFilter(): void {
	applyArchiveFilter();
	document.addEventListener("astro:after-swap", applyArchiveFilter);
}
