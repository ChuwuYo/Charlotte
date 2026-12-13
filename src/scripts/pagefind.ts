import type { SearchResult } from "@/global";

export interface PagefindResultItem {
	data: () => Promise<SearchResult>;
}

export interface Pagefind {
	search: (query: string) => Promise<{
		results: PagefindResultItem[];
	}>;
}

const RETRY_COOLDOWN_MS = 10_000;
let pending: Promise<Pagefind | null> | undefined;
let retryAt = 0;

// Load and warm Pagefind (JS + WASM + index metadata) on first search intent
export function loadPagefind(): Promise<Pagefind | null> {
	if (!import.meta.env.PROD) return Promise.resolve(null);
	if (!pending) {
		if (Date.now() < retryAt) return Promise.resolve(null);
		const url = `${import.meta.env.BASE_URL.replace(/\/$/, "")}/pagefind/pagefind.js`;
		pending = import(/* @vite-ignore */ url)
			.then(async (pagefind) => {
				await pagefind.options({ excerptLength: 20 });
				await pagefind.init();
				return pagefind as Pagefind;
			})
			.catch((error) => {
				console.warn("Pagefind load failed:", error);
				pending = undefined;
				retryAt = Date.now() + RETRY_COOLDOWN_MS;
				return null;
			});
	}
	return pending;
}
