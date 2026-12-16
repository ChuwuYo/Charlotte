// Desktop dropdown & mobile native <dialog> Pagefind search with <template> cloning
import { url } from "@utils/url-utils";
import type { SearchResult } from "@/global";
import { loadPagefind, type PagefindResultItem } from "./pagefind";
import { closePanels, type PanelController, registerPanel } from "./panels";

const PAGE_SIZE = 8;

const FAKE_RESULT: SearchResult[] = [
	{
		url: url("/#dev-search-1"),
		meta: { title: "This Is a Fake Search Result" },
		excerpt:
			"Because the search cannot work in the <mark>dev</mark> environment.",
	},
	{
		url: url("/#dev-search-2"),
		meta: { title: "If You Want to Test the Search" },
		excerpt: "Try running <mark>pnpm build && pnpm preview</mark> instead.",
	},
];

// Render Pagefind excerpt safely: keep only text nodes and <mark> highlights
function renderSafeExcerpt(target: HTMLElement, html: string): void {
	const parsed = document.createElement("template");
	parsed.innerHTML = html;
	const walk = (src: Node, dst: Node) => {
		for (const node of src.childNodes) {
			if (node.nodeType === Node.TEXT_NODE) {
				dst.appendChild(document.createTextNode(node.textContent ?? ""));
			} else if (
				node.nodeType === Node.ELEMENT_NODE &&
				(node as HTMLElement).tagName === "MARK"
			) {
				const mark = document.createElement("mark");
				walk(node, mark);
				dst.appendChild(mark);
			} else if (node.childNodes.length > 0) {
				walk(node, dst);
			}
		}
	};
	walk(parsed.content, target);
}

export function initSearch(): void {
	const searchBar = document.getElementById("search-bar");
	const desktopInput = document.getElementById(
		"search-input-desktop",
	) as HTMLInputElement | null;
	const desktopPanel = document.getElementById("search-panel");
	const switchBtn = document.getElementById(
		"search-switch",
	) as HTMLButtonElement | null;
	const mobileDialog = document.getElementById(
		"search-dialog",
	) as HTMLDialogElement | null;
	const mobileInput = document.getElementById(
		"search-input-mobile",
	) as HTMLInputElement | null;
	const resultTpl = document.getElementById(
		"search-result-tpl",
	) as HTMLTemplateElement | null;

	if (!desktopPanel || !resultTpl) return;

	const desktopClear = searchBar?.querySelector<HTMLButtonElement>(
		'[data-search-clear="desktop"]',
	);
	const mobileClear = mobileDialog?.querySelector<HTMLButtonElement>(
		'[data-search-clear="mobile"]',
	);
	const mobileCancel = mobileDialog?.querySelector<HTMLButtonElement>(
		"[data-search-cancel]",
	);
	const desktopResults = desktopPanel.querySelector<HTMLElement>(
		'[data-search-results="desktop"]',
	);
	const mobileResults = mobileDialog?.querySelector<HTMLElement>(
		'[data-search-results="mobile"]',
	);

	const labels = {
		noResults: desktopPanel.dataset.i18nNoResults ?? "No results",
		showMore: desktopPanel.dataset.i18nShowMore ?? "Show more",
		loading: desktopPanel.dataset.i18nLoading ?? "Loading...",
	};

	let keyword = "";
	let results: SearchResult[] = [];
	let remaining: PagefindResultItem[] = [];
	let searchedQuery: string | null = null;
	let inFlightQuery: string | null = null;
	let searching = false;
	let loadingMore = false;
	// Separate tokens so cancelling an in-flight search/loadMore never corrupts committed results
	let searchSeq = 0;
	let loadMoreSeq = 0;
	// Suppress synchronous focus-return reopen when Escape closes the desktop panel
	let ignoreDesktopFocus = false;

	const warmPagefind = () => {
		if (import.meta.env.PROD) void loadPagefind();
	};
	const warmOnHover = (e: PointerEvent) => {
		if (e.pointerType !== "touch") warmPagefind();
	};

	const syncKeywordUI = () => {
		if (desktopInput && desktopInput.value !== keyword)
			desktopInput.value = keyword;
		if (mobileInput && mobileInput.value !== keyword)
			mobileInput.value = keyword;
		const empty = keyword.length === 0;
		if (desktopClear) desktopClear.hidden = empty;
		if (mobileClear) mobileClear.hidden = empty;
	};

	const createItemNode = (item: SearchResult): DocumentFragment => {
		const frag = resultTpl.content.cloneNode(true) as DocumentFragment;
		const link = frag.querySelector<HTMLAnchorElement>("a");
		const titleEl = frag.querySelector<HTMLElement>("[data-title]");
		const excerptEl = frag.querySelector<HTMLElement>("[data-excerpt]");
		if (link) link.href = item.url;
		if (titleEl) titleEl.textContent = item.meta.title;
		if (excerptEl) renderSafeExcerpt(excerptEl, item.excerpt);
		return frag;
	};

	const createLoadMoreBtn = (): HTMLButtonElement => {
		const btn = document.createElement("button");
		btn.type = "button";
		btn.dataset.searchMore = "";
		btn.disabled = loadingMore;
		btn.className =
			"mt-1 w-full py-2.5 px-3 rounded-xl text-sm font-bold text-(--primary-text) hover:bg-(--btn-plain-bg-hover) active:bg-(--btn-plain-bg-active) disabled:opacity-50 transition-ui";
		btn.textContent = loadingMore
			? labels.loading
			: `${labels.showMore} (${remaining.length})`;
		btn.addEventListener("click", loadMore);
		return btn;
	};

	const renderContainer = (
		container: HTMLElement | null | undefined,
		appendBatch?: SearchResult[],
	) => {
		if (!container) return;
		const visible =
			results.length > 0 || (searchedQuery !== null && keyword.trim() !== "");
		container.hidden = !visible;
		if (!visible) {
			container.replaceChildren();
			return;
		}

		if (appendBatch) {
			const existingMore =
				container.querySelector<HTMLButtonElement>("[data-search-more]");
			const frag = document.createDocumentFragment();
			for (const item of appendBatch) frag.appendChild(createItemNode(item));
			if (existingMore) {
				container.insertBefore(frag, existingMore);
				if (remaining.length > 0) {
					existingMore.disabled = loadingMore;
					existingMore.textContent = loadingMore
						? labels.loading
						: `${labels.showMore} (${remaining.length})`;
				} else {
					existingMore.remove();
				}
			} else {
				container.appendChild(frag);
				if (remaining.length > 0) container.appendChild(createLoadMoreBtn());
			}
			return;
		}

		const frag = document.createDocumentFragment();
		if (results.length > 0) {
			for (const item of results) frag.appendChild(createItemNode(item));
			if (remaining.length > 0) frag.appendChild(createLoadMoreBtn());
		} else {
			const empty = document.createElement("div");
			empty.className = "px-3 py-6 text-center text-sm text-50";
			empty.textContent = labels.noResults;
			frag.appendChild(empty);
		}
		container.replaceChildren(frag);
	};

	const renderAll = (appendBatch?: SearchResult[]) => {
		renderContainer(desktopResults, appendBatch);
		renderContainer(mobileResults, appendBatch);
	};

	const syncLoadMoreButtons = () => {
		for (const container of [desktopResults, mobileResults]) {
			const btn =
				container?.querySelector<HTMLButtonElement>("[data-search-more]");
			if (!btn) continue;
			if (remaining.length === 0) {
				btn.remove();
				continue;
			}
			btn.disabled = loadingMore || searching;
			btn.textContent = loadingMore
				? labels.loading
				: `${labels.showMore} (${remaining.length})`;
		}
	};

	// Track visual viewport (soft keyboard) and lock background scroll while mobile dialog is open
	let mobileActive = false;
	let prevOverflow = "";

	const syncViewport = () => {
		if (!mobileDialog) return;
		const vv = window.visualViewport;
		if (!vv) {
			mobileDialog.style.removeProperty("--search-vh");
			mobileDialog.style.removeProperty("--search-vtop");
			return;
		}
		mobileDialog.style.setProperty("--search-vh", `${Math.round(vv.height)}px`);
		mobileDialog.style.setProperty(
			"--search-vtop",
			`${Math.round(vv.offsetTop)}px`,
		);
	};

	const setMobileActive = (active: boolean) => {
		if (active === mobileActive) return;
		mobileActive = active;
		const vv = window.visualViewport;
		if (active) {
			prevOverflow = document.documentElement.style.overflow;
			document.documentElement.style.overflow = "hidden";
			syncViewport();
			vv?.addEventListener("resize", syncViewport);
			vv?.addEventListener("scroll", syncViewport);
		} else {
			document.documentElement.style.overflow = prevOverflow;
			vv?.removeEventListener("resize", syncViewport);
			vv?.removeEventListener("scroll", syncViewport);
		}
	};

	let searchController: PanelController | undefined;

	const openMobile = () => {
		if (!mobileDialog || mobileDialog.open) return;
		closePanels(false, searchController);
		mobileDialog.showModal();
		switchBtn?.setAttribute("aria-expanded", "true");
		setMobileActive(true);
		warmPagefind();
		const trimmed = keyword.trim();
		if (
			trimmed &&
			searchedQuery !== trimmed &&
			!(searching && inFlightQuery === trimmed)
		)
			void search(keyword, false);
		requestAnimationFrame(() => {
			if (mobileDialog.open) mobileInput?.focus();
		});
	};

	const closeMobile = () => {
		if (mobileDialog?.open) mobileDialog.close();
	};

	const setDesktopPanelOpen = (open: boolean) => {
		if (open) {
			const active = document.activeElement;
			if (
				!active ||
				(!searchBar?.contains(active) && !desktopPanel.contains(active))
			)
				return;
		}
		if (open) closePanels(false, searchController);
		desktopPanel.classList.toggle("float-panel-closed", !open);
	};

	const cancelInFlight = () => {
		++searchSeq;
		++loadMoreSeq;
		searching = false;
		inFlightQuery = null;
		loadingMore = false;
		syncLoadMoreButtons();
	};

	async function search(raw: string, desktop: boolean): Promise<void> {
		const id = ++searchSeq;
		++loadMoreSeq;
		loadingMore = false;
		const query = raw.trim();
		if (!query) {
			searching = false;
			inFlightQuery = null;
			if (desktop) setDesktopPanelOpen(false);
			results = [];
			remaining = [];
			searchedQuery = null;
			renderAll();
			return;
		}
		searching = true;
		inFlightQuery = query;
		syncLoadMoreButtons();
		if (results.length === 0 && searchedQuery !== null) {
			searchedQuery = null;
			renderAll();
		}
		try {
			if (import.meta.env.DEV) {
				results = FAKE_RESULT;
				remaining = [];
				searchedQuery = query;
				searching = false;
				inFlightQuery = null;
			} else {
				const pagefind = await loadPagefind();
				if (id !== searchSeq) return;
				if (!pagefind) {
					searching = false;
					inFlightQuery = null;
					results = [];
					remaining = [];
					searchedQuery = null;
					renderAll();
					if (desktop) setDesktopPanelOpen(false);
					return;
				}
				const response = await pagefind.search(query);
				const head = response.results.slice(0, PAGE_SIZE);
				const tail = response.results.slice(PAGE_SIZE);
				const data = await Promise.all(head.map((item) => item.data()));
				if (id !== searchSeq) return;
				searching = false;
				inFlightQuery = null;
				results = data;
				remaining = tail;
				searchedQuery = query;
			}
			renderAll();
			if (desktop) setDesktopPanelOpen(true);
		} catch (error) {
			console.error("Search error:", error);
			if (id !== searchSeq) return;
			searching = false;
			inFlightQuery = null;
			results = [];
			remaining = [];
			searchedQuery = null;
			renderAll();
			if (desktop) setDesktopPanelOpen(false);
		}
	}

	async function loadMore(e: MouseEvent): Promise<void> {
		// Keep panels.ts document click listener from treating a removed button as an outside click
		e.stopPropagation();
		if (searching || loadingMore || remaining.length === 0) return;
		const id = ++loadMoreSeq;
		loadingMore = true;
		syncLoadMoreButtons();
		const batch = remaining.slice(0, PAGE_SIZE);
		const nextTail = remaining.slice(PAGE_SIZE);
		try {
			const data = await Promise.all(batch.map((item) => item.data()));
			if (id !== loadMoreSeq) return;
			results = [...results, ...data];
			remaining = nextTail;
			loadingMore = false;
			renderAll(data);
		} catch (error) {
			console.error("Search load more error:", error);
			if (id === loadMoreSeq) {
				loadingMore = false;
				syncLoadMoreButtons();
			}
		}
	}

	const clearKeyword = (e: MouseEvent, desktop: boolean) => {
		e.stopPropagation();
		keyword = "";
		syncKeywordUI();
		void search("", desktop);
		(desktop ? desktopInput : mobileInput)?.focus();
	};

	searchBar?.addEventListener("pointerenter", warmOnHover);
	searchBar?.addEventListener("focusin", warmPagefind);

	desktopInput?.addEventListener("input", () => {
		keyword = desktopInput.value;
		syncKeywordUI();
		void search(keyword, true);
	});
	desktopInput?.addEventListener("focus", () => {
		if (ignoreDesktopFocus) {
			ignoreDesktopFocus = false;
			return;
		}
		const trimmed = keyword.trim();
		if (!trimmed) return;
		if (searchedQuery === trimmed && !searching) {
			setDesktopPanelOpen(true);
			return;
		}
		if (searching && inFlightQuery === trimmed) return;
		void search(keyword, true);
	});
	desktopClear?.addEventListener("mousedown", (e) => e.preventDefault());
	desktopClear?.addEventListener("click", (e) => clearKeyword(e, true));

	switchBtn?.addEventListener("click", openMobile);
	switchBtn?.addEventListener("pointerenter", warmOnHover);
	switchBtn?.addEventListener("focus", warmPagefind);

	mobileDialog?.addEventListener("close", () => {
		cancelInFlight();
		setMobileActive(false);
		switchBtn?.setAttribute("aria-expanded", "false");
		mobileInput?.blur();
	});
	mobileDialog?.addEventListener("click", (e) => {
		if (e.target === mobileDialog) closeMobile();
	});
	mobileInput?.addEventListener("input", () => {
		keyword = mobileInput.value;
		syncKeywordUI();
		void search(keyword, false);
	});
	mobileClear?.addEventListener("click", (e) => clearKeyword(e, false));
	mobileCancel?.addEventListener("click", closeMobile);
	mobileResults?.addEventListener(
		"scroll",
		() => {
			if (document.activeElement === mobileInput) mobileInput?.blur();
		},
		{ passive: true },
	);

	matchMedia("(min-width: 1024px)").addEventListener("change", (e) => {
		if (e.matches) closeMobile();
		else setDesktopPanelOpen(false);
	});

	searchController = registerPanel({
		contains: (target) =>
			desktopPanel.contains(target) ||
			Boolean(searchBar?.contains(target)) ||
			Boolean(mobileDialog?.contains(target)) ||
			Boolean(switchBtn?.contains(target)),
		close: (restoreFocus = false) => {
			if (searching || loadingMore) cancelInFlight();
			closeMobile();
			if (desktopPanel.classList.contains("float-panel-closed")) return;
			const hadFocus =
				restoreFocus && desktopPanel.contains(document.activeElement);
			setDesktopPanelOpen(false);
			ignoreDesktopFocus = true;
			queueMicrotask(() => {
				ignoreDesktopFocus = false;
			});
			if (hadFocus) desktopInput?.focus();
		},
	});
}
