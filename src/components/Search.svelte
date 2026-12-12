<script lang="ts">
import I18nKey from "@i18n/i18nKey";
import { i18n } from "@i18n/translation";
import Icon from "@iconify/svelte/dist/OfflineIcon.svelte";
import type { IconMap } from "@utils/icon-data";
import { url } from "@utils/url-utils.ts";
import { onMount } from "svelte";
import type { SearchResult } from "@/global";
import { loadPagefind } from "@/scripts/pagefind";

let { icons }: { icons: IconMap } = $props();

let keywordDesktop = $state("");
let keywordMobile = $state("");
let result: SearchResult[] = $state([]);

// Dev server has no Pagefind index
const fakeResult: SearchResult[] = [
	{
		url: url("/"),
		meta: { title: "This Is a Fake Search Result" },
		excerpt:
			"Because the search cannot work in the <mark>dev</mark> environment.",
	},
	{
		url: url("/"),
		meta: { title: "If You Want to Test the Search" },
		excerpt: "Try running <mark>npm build && npm preview</mark> instead.",
	},
];

let searchBar: HTMLDivElement | undefined = $state();
let switchBtn: HTMLButtonElement | undefined = $state();
let mobileInput: HTMLInputElement | undefined = $state();

const panel = () => document.getElementById("search-panel");

const warmPagefind = () => {
	if (import.meta.env.PROD) void loadPagefind();
};

const warmOnHover = (e: PointerEvent) => {
	if (e.pointerType !== "touch") warmPagefind();
};

function setPanelOpen(open: boolean) {
	const el = panel();
	if (!el) return;
	el.classList.toggle("float-panel-closed", !open);
	switchBtn?.setAttribute("aria-expanded", String(open));
}

function togglePanel() {
	const el = panel();
	if (!el) return;
	const open = el.classList.contains("float-panel-closed");
	setPanelOpen(open);
	if (open) {
		warmPagefind();
		requestAnimationFrame(() => {
			if (!el.classList.contains("float-panel-closed")) mobileInput?.focus();
		});
	}
}

// Desktop opens the panel only when there are results and search still has focus
function setPanelVisibility(show: boolean, isDesktop: boolean) {
	if (!isDesktop) return;
	if (show) {
		const active = document.activeElement;
		if (!active || (!searchBar?.contains(active) && !panel()?.contains(active)))
			return;
	}
	setPanelOpen(show);
}

// Drop responses from searches superseded by newer input, dismiss, or navigation
let seq = 0;

async function search(keyword: string, isDesktop: boolean) {
	const id = ++seq;
	if (!keyword) {
		setPanelVisibility(false, isDesktop);
		result = [];
		return;
	}
	try {
		if (import.meta.env.DEV) {
			result = fakeResult;
		} else {
			const pagefind = await loadPagefind();
			if (id !== seq) return;
			if (!pagefind) {
				result = [];
				setPanelVisibility(false, isDesktop);
				return;
			}
			const response = await pagefind.search(keyword);
			const data = await Promise.all(
				response.results.map((item) => item.data()),
			);
			if (id !== seq) return;
			result = data;
		}
		setPanelVisibility(result.length > 0, isDesktop);
	} catch (error) {
		console.error("Search error:", error);
		if (id !== seq) return;
		result = [];
		setPanelVisibility(false, isDesktop);
	}
}

onMount(() => {
	const panelEl = panel();
	const onPanelClose = () => {
		++seq;
		switchBtn?.setAttribute("aria-expanded", "false");
	};
	const onNavigate = () => {
		++seq;
	};
	panelEl?.addEventListener("panel:close", onPanelClose);
	document.addEventListener("astro:before-preparation", onNavigate);
	return () => {
		++seq;
		panelEl?.removeEventListener("panel:close", onPanelClose);
		document.removeEventListener("astro:before-preparation", onNavigate);
	};
});
</script>

<!-- search bar for desktop view -->
<div bind:this={searchBar} id="search-bar" onpointerenter={warmOnHover} onfocusin={warmPagefind} class="search-container hidden lg:flex items-center h-11 mr-2 rounded-lg
      bg-black/[0.04] hover:bg-black/[0.06] focus-within:bg-black/[0.06]
      dark:bg-white/5 dark:hover:bg-white/10 dark:focus-within:bg-white/10
">
    <Icon icon={icons["material-symbols:search"]} class="absolute icon-5 pointer-events-none ml-3 my-auto text-30"></Icon>
    <input name="search" enterkeyhint="search" aria-label={i18n(I18nKey.search)} placeholder={i18n(I18nKey.search)} bind:value={keywordDesktop} oninput={(e) => search(e.currentTarget.value, true)} onfocus={() => search(keywordDesktop, true)}
           class="motion-safe:transition-[width] pl-10 text-ui bg-transparent outline-0
          h-full w-40 active:w-60 focus:w-60 text-75 placeholder:text-50"
     >
</div>

<!-- toggle btn for phone/tablet view -->
<button bind:this={switchBtn} onclick={togglePanel} onpointerenter={warmOnHover} onfocus={warmPagefind} aria-label="Search Panel" aria-controls="search-panel" aria-expanded="false" id="search-switch"
        class="btn-plain scale-animation lg:!hidden rounded-lg w-11 h-11 press">
    <Icon icon={icons["material-symbols:search"]} class="icon-5"></Icon>
</button>

<!-- search panel -->
<div id="search-panel" class="float-panel float-panel-closed search-panel absolute md:w-120
top-20 left-4 md:left-[unset] right-4 shadow-2xl rounded-2xl p-2">

    <!-- search bar inside panel for phone/tablet -->
    <div id="search-bar-inside" class="search-container flex relative lg:hidden items-center h-11 rounded-xl
      bg-black/[0.04] hover:bg-black/[0.06] focus-within:bg-black/[0.06]
      dark:bg-white/5 dark:hover:bg-white/10 dark:focus-within:bg-white/10
  ">
        <Icon icon={icons["material-symbols:search"]} class="absolute icon-5 pointer-events-none ml-3 my-auto text-30"></Icon>
        <input bind:this={mobileInput} name="search" enterkeyhint="search" aria-label={i18n(I18nKey.search)} placeholder={i18n(I18nKey.search)} bind:value={keywordMobile} oninput={(e) => search(e.currentTarget.value, false)}
               class="pl-10 absolute inset-0 text-input bg-transparent outline-0
               focus:w-60 text-75 placeholder:text-50"
        >
    </div>

    <!-- search results -->
    {#each result as item}
        <a href={item.url}
           class="transition-ui first-of-type:mt-2 lg:first-of-type:mt-0 group block
 rounded-xl text-lg px-3 py-2 hover:bg-[var(--btn-plain-bg-hover)] active:bg-[var(--btn-plain-bg-active)]">
            <div class="transition-ui text-90 inline-flex font-bold group-hover:text-[var(--primary-text)]">
                {item.meta.title}<Icon icon={icons["fa6-solid:chevron-right"]} class="icon-3 translate-x-1 my-auto text-(--primary-text)"></Icon>
            </div>
            <div class="text-meta text-50">
                {@html item.excerpt}
            </div>
        </a>
    {/each}
</div>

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
  .search-panel {
    max-height: calc(100vh - var(--spacing) * 25);
    max-height: calc(100dvh - var(--spacing) * 25);
    overflow-y: auto;
    overscroll-behavior: contain;
  }
</style>
