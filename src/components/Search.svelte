<script lang="ts">
import I18nKey from "@i18n/i18nKey";
import { i18n } from "@i18n/translation";
import Icon from "@iconify/svelte/dist/OfflineIcon.svelte";
import type { IconMap } from "@utils/icon-data";
import { url } from "@utils/url-utils.ts";
import { onMount } from "svelte";
import type { SearchResult } from "@/global";
import { loadPagefind, type PagefindResultItem } from "@/scripts/pagefind";

let { icons }: { icons: IconMap } = $props();

const PAGE_SIZE = 8;

let keyword = $state("");
let result: SearchResult[] = $state([]);
let remaining: PagefindResultItem[] = $state([]);
let searched = $state(false);
let loadingMore = $state(false);

// Dev server has no Pagefind index (distinct URLs for keyed {#each})
const fakeResult: SearchResult[] = [
	{
		url: url("/#dev-search-1"),
		meta: { title: "This Is a Fake Search Result" },
		excerpt:
			"Because the search cannot work in the <mark>dev</mark> environment.",
	},
	{
		url: url("/#dev-search-2"),
		meta: { title: "If You Want to Test the Search" },
		excerpt: "Try running <mark>npm build && npm preview</mark> instead.",
	},
];

let searchBar: HTMLDivElement | undefined = $state();
let desktopInput: HTMLInputElement | undefined = $state();
let desktopPanel: HTMLDivElement | undefined = $state();
let switchBtn: HTMLButtonElement | undefined = $state();
let mobileDialog: HTMLDialogElement | undefined = $state();
let mobileInput: HTMLInputElement | undefined = $state();

const warmPagefind = () => {
	if (import.meta.env.PROD) void loadPagefind();
};

const warmOnHover = (e: PointerEvent) => {
	if (e.pointerType !== "touch") warmPagefind();
};

// Track visual viewport (soft keyboard) and lock background scroll while mobile dialog is open
let mobileActive = false;
let prevOverflow = "";

function syncViewport() {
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
}

function setMobileActive(active: boolean) {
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
}

function openMobile() {
	if (!mobileDialog || mobileDialog.open) return;
	mobileDialog.showModal();
	switchBtn?.setAttribute("aria-expanded", "true");
	setMobileActive(true);
	warmPagefind();
	if (keyword.trim() && !searched) void search(keyword, false);
	requestAnimationFrame(() => {
		if (mobileDialog?.open) mobileInput?.focus();
	});
}

function closeMobile() {
	if (mobileDialog?.open) mobileDialog.close();
}

function onMobileClose() {
	++seq;
	loadingMore = false;
	setMobileActive(false);
	switchBtn?.setAttribute("aria-expanded", "false");
	mobileInput?.blur();
}

function onDialogClick(e: MouseEvent) {
	if (e.target === mobileDialog) closeMobile();
}

function setDesktopPanelOpen(open: boolean) {
	if (!desktopPanel) return;
	if (open) {
		const active = document.activeElement;
		if (
			!active ||
			(!searchBar?.contains(active) && !desktopPanel.contains(active))
		)
			return;
	}
	desktopPanel.classList.toggle("float-panel-closed", !open);
}

// Drop responses from searches superseded by newer input, dismiss, or navigation
let seq = 0;
// Suppress synchronous focus-return reopen when Escape closes the desktop panel
let ignoreDesktopFocus = false;

async function search(raw: string, desktop: boolean) {
	const id = ++seq;
	loadingMore = false;
	const query = raw.trim();
	if (!query) {
		if (desktop) setDesktopPanelOpen(false);
		result = [];
		remaining = [];
		searched = false;
		return;
	}
	remaining = [];
	searched = false;
	try {
		if (import.meta.env.DEV) {
			result = fakeResult;
			remaining = [];
			searched = true;
		} else {
			const pagefind = await loadPagefind();
			if (id !== seq) return;
			if (!pagefind) {
				result = [];
				remaining = [];
				if (desktop) setDesktopPanelOpen(false);
				return;
			}
			const response = await pagefind.search(query);
			const head = response.results.slice(0, PAGE_SIZE);
			const tail = response.results.slice(PAGE_SIZE);
			const data = await Promise.all(head.map((item) => item.data()));
			if (id !== seq) return;
			result = data;
			remaining = tail;
			searched = true;
		}
		if (desktop) setDesktopPanelOpen(true);
	} catch (error) {
		console.error("Search error:", error);
		if (id !== seq) return;
		result = [];
		remaining = [];
		if (desktop) setDesktopPanelOpen(false);
	}
}

async function loadMore(e: MouseEvent) {
	// Keep panels.ts document click listener from treating a removed button as an outside click
	e.stopPropagation();
	if (loadingMore || remaining.length === 0) return;
	const id = seq;
	loadingMore = true;
	const batch = remaining.slice(0, PAGE_SIZE);
	const nextTail = remaining.slice(PAGE_SIZE);
	try {
		const data = await Promise.all(batch.map((item) => item.data()));
		if (id !== seq) return;
		result = [...result, ...data];
		remaining = nextTail;
	} catch (error) {
		console.error("Search load more error:", error);
	} finally {
		if (id === seq) loadingMore = false;
	}
}

function clearKeyword(e: MouseEvent, desktop: boolean) {
	e.stopPropagation();
	keyword = "";
	search("", desktop);
	(desktop ? desktopInput : mobileInput)?.focus();
}

function onDesktopFocus() {
	if (ignoreDesktopFocus) {
		ignoreDesktopFocus = false;
		return;
	}
	void search(keyword, true);
}

function dismissKeyboardOnScroll() {
	if (document.activeElement === mobileInput) {
		mobileInput?.blur();
	}
}

onMount(() => {
	const panel = desktopPanel;
	const desktopMql = matchMedia("(min-width: 1024px)");

	const onMediaChange = (e: MediaQueryListEvent) => {
		if (e.matches) closeMobile();
		else setDesktopPanelOpen(false);
	};
	desktopMql.addEventListener("change", onMediaChange);

	const onDesktopPanelClose = () => {
		++seq;
		loadingMore = false;
		ignoreDesktopFocus = true;
		queueMicrotask(() => {
			ignoreDesktopFocus = false;
		});
	};
	const onNavigate = () => {
		++seq;
		loadingMore = false;
		closeMobile();
	};

	panel?.addEventListener("panel:close", onDesktopPanelClose);
	document.addEventListener("astro:before-preparation", onNavigate);
	return () => {
		++seq;
		setMobileActive(false);
		desktopMql.removeEventListener("change", onMediaChange);
		panel?.removeEventListener("panel:close", onDesktopPanelClose);
		document.removeEventListener("astro:before-preparation", onNavigate);
	};
});
</script>

{#snippet resultsList(mobile: boolean)}
    {#if result.length > 0 || (searched && keyword.trim())}
        <div class="search-results flex-1 min-h-0 overflow-y-auto overscroll-contain p-2"
             onscroll={mobile ? dismissKeyboardOnScroll : undefined}>
            {#each result as item (item.url)}
                <a href={item.url}
                   class="search-result-item transition-ui group block rounded-xl px-3 py-2.5 hover:bg-[var(--btn-plain-bg-hover)] active:bg-[var(--btn-plain-bg-active)]">
                    <div class="transition-ui text-90 flex items-center justify-between gap-2 text-base font-bold group-hover:text-[var(--primary-text)]">
                        <span class="truncate">{item.meta.title}</span>
                        <Icon icon={icons["fa6-solid:chevron-right"]} class="icon-3 shrink-0 text-(--primary-text)"></Icon>
                    </div>
                    <div class="text-meta text-50 mt-0.5 line-clamp-2">
                        {@html item.excerpt}
                    </div>
                </a>
            {:else}
                <div class="px-3 py-6 text-center text-sm text-50">
                    {i18n(I18nKey.noResults)}
                </div>
            {/each}

            {#if remaining.length > 0}
                <button type="button" onclick={loadMore} disabled={loadingMore}
                        class="mt-1 w-full py-2.5 px-3 rounded-xl text-sm font-bold text-(--primary-text) hover:bg-(--btn-plain-bg-hover) active:bg-(--btn-plain-bg-active) disabled:opacity-50 transition-ui">
                    {loadingMore ? i18n(I18nKey.loading) : `${i18n(I18nKey.showMore)} (${remaining.length})`}
                </button>
            {/if}
        </div>
    {/if}
{/snippet}

<!-- search bar for desktop view -->
<div bind:this={searchBar} id="search-bar" onpointerenter={warmOnHover} onfocusin={warmPagefind} class="group search-container hidden lg:flex relative items-center h-11 mr-2 rounded-lg
      bg-black/[0.04] hover:bg-black/[0.06] focus-within:bg-black/[0.06]
      dark:bg-white/5 dark:hover:bg-white/10 dark:focus-within:bg-white/10
">
    <Icon icon={icons["material-symbols:search"]} class="absolute icon-5 pointer-events-none ml-3 my-auto text-30"></Icon>
    <input bind:this={desktopInput} name="search" enterkeyhint="search" aria-label={i18n(I18nKey.search)} placeholder={i18n(I18nKey.search)} bind:value={keyword} oninput={(e) => search(e.currentTarget.value, true)} onfocus={onDesktopFocus}
           class="motion-safe:transition-[width] pl-10 pr-9 text-ui bg-transparent outline-0
          h-full w-40 group-focus-within:w-60 text-75 placeholder:text-50"
     >
    {#if keyword}
        <button type="button" onmousedown={(e) => e.preventDefault()} onclick={(e) => clearKeyword(e, true)} aria-label={i18n(I18nKey.clear)}
                class="absolute right-2 w-6 h-6 rounded-full flex items-center justify-center text-50 hover:text-90 hover:bg-black/10 dark:hover:bg-white/10 transition-ui">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg>
        </button>
    {/if}
</div>

<!-- desktop non-modal dropdown panel -->
<div bind:this={desktopPanel} id="search-panel"
     class="float-panel float-panel-closed search-panel hidden lg:flex flex-col absolute w-120 top-16 right-0 shadow-2xl rounded-2xl">
    {@render resultsList(false)}
</div>

<!-- toggle btn for phone/tablet view -->
<button bind:this={switchBtn} onclick={openMobile} onpointerenter={warmOnHover} onfocus={warmPagefind} aria-label={i18n(I18nKey.search)} aria-controls="search-dialog" aria-expanded="false" id="search-switch"
        class="btn-plain scale-animation lg:!hidden rounded-lg w-11 h-11 press">
    <Icon icon={icons["material-symbols:search"]} class="icon-5"></Icon>
</button>

<!-- mobile/tablet native top-layer modal search sheet -->
<dialog bind:this={mobileDialog} id="search-dialog" onclose={onMobileClose} onclick={onDialogClick}
        aria-label={i18n(I18nKey.search)} class="search-dialog search-panel lg:hidden">
    <div class="flex items-center gap-2 p-2.5 border-b border-black/5 dark:border-white/10 shrink-0">
        <div id="search-bar-inside" class="search-container flex flex-1 min-w-0 items-center h-11 rounded-xl px-3 gap-2
          bg-black/[0.04] hover:bg-black/[0.06] focus-within:bg-black/[0.06]
          dark:bg-white/5 dark:hover:bg-white/10 dark:focus-within:bg-white/10
      ">
            <Icon icon={icons["material-symbols:search"]} class="icon-5 shrink-0 pointer-events-none text-30"></Icon>
            <input bind:this={mobileInput} name="search" enterkeyhint="search" aria-label={i18n(I18nKey.search)} placeholder={i18n(I18nKey.search)} bind:value={keyword} oninput={(e) => search(e.currentTarget.value, false)}
                   class="flex-1 min-w-0 w-full h-full text-input bg-transparent outline-0 text-75 placeholder:text-50"
            >
            {#if keyword}
                <button type="button" onclick={(e) => clearKeyword(e, false)} aria-label={i18n(I18nKey.clear)}
                        class="w-7 h-7 shrink-0 rounded-full flex items-center justify-center text-50 hover:text-90 bg-black/5 dark:bg-white/10 transition-ui">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg>
                </button>
            {/if}
        </div>
        <button type="button" onclick={closeMobile}
                class="shrink-0 px-2.5 h-11 rounded-xl text-sm font-bold text-(--primary-text) hover:bg-(--btn-plain-bg-hover) active:bg-(--btn-plain-bg-active) transition-ui">
            {i18n(I18nKey.cancel)}
        </button>
    </div>
    {@render resultsList(true)}
</dialog>

<style>
  input:focus {
    outline: 0;
  }
  input {
    caret-color: var(--primary);
  }
  .search-container {
    border: 2px solid transparent;
    transition: border-color 0.2s ease, box-shadow 0.2s ease;
  }
  .search-container:focus-within {
    border-color: var(--primary);
    box-shadow: 0 0 0 3px color-mix(in srgb, var(--primary) 20%, transparent);
  }
  @media (hover: hover) and (pointer: fine) {
    .search-container:hover {
      border-color: var(--primary);
      box-shadow: 0 0 0 3px color-mix(in srgb, var(--primary) 20%, transparent);
    }
  }

  /* Desktop dropdown max height */
  #search-panel {
    max-height: calc(100vh - var(--spacing) * 25);
    max-height: calc(100dvh - var(--spacing) * 25);
  }

  /* Mobile/tablet native top-layer <dialog> sheet */
  .search-dialog {
    margin: 0;
    padding: 0;
    border: 0;
    max-width: none;
    max-height: var(--search-vh, 100dvh);
    width: 100%;
    position: fixed;
    top: var(--search-vtop, 0px);
    left: 0;
    right: 0;
    background: var(--float-panel-bg);
    color: inherit;
    border-radius: 0 0 var(--radius-large) var(--radius-large);
    box-shadow: 0 18px 42px rgb(0 0 0 / 0.32);
    flex-direction: column;
    overflow: hidden;
    opacity: 0;
    transform: translateY(-8px);
    transition:
      opacity var(--duration-fast) ease,
      transform var(--duration-fast) var(--ease-standard),
      overlay var(--duration-fast) allow-discrete,
      display var(--duration-fast) allow-discrete;
  }
  .search-dialog[open] {
    display: flex;
    opacity: 1;
    transform: translateY(0);
  }
  .search-dialog::backdrop {
    background: rgb(0 0 0 / 0.5);
    backdrop-filter: blur(4px);
    -webkit-backdrop-filter: blur(4px);
    opacity: 0;
    transition:
      opacity var(--duration-fast) ease,
      overlay var(--duration-fast) allow-discrete,
      display var(--duration-fast) allow-discrete;
  }
  .search-dialog[open]::backdrop {
    opacity: 1;
  }
  @starting-style {
    .search-dialog[open] {
      opacity: 0;
      transform: translateY(-8px);
    }
    .search-dialog[open]::backdrop {
      opacity: 0;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .search-dialog,
    .search-dialog::backdrop {
      transition: none;
    }
    .search-dialog {
      transform: none;
    }
  }

  .search-results {
    scrollbar-width: thin;
    scrollbar-color: var(--scrollbar-bg) transparent;
  }
  .search-result-item + .search-result-item {
    border-top: 1px solid color-mix(in srgb, currentColor 8%, transparent);
    border-top-left-radius: 0;
    border-top-right-radius: 0;
  }
</style>
