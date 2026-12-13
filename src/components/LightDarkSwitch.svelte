<script lang="ts">
import { AUTO_MODE, DARK_MODE, LIGHT_MODE } from "@constants/constants.ts";
import I18nKey from "@i18n/i18nKey";
import { i18n } from "@i18n/translation";
import Icon from "@iconify/svelte/dist/OfflineIcon.svelte";
import type { IconMap } from "@utils/icon-data";
import {
	applyThemeToDocument,
	getStoredTheme,
	onStoredSetting,
	setTheme,
} from "@utils/setting-utils.ts";
import { onMount } from "svelte";
import type { LIGHT_DARK_MODE } from "@/types/config.ts";

let { icons }: { icons: IconMap } = $props();

const seq: LIGHT_DARK_MODE[] = [LIGHT_MODE, DARK_MODE, AUTO_MODE];
let mode: LIGHT_DARK_MODE = $state(AUTO_MODE);
let wrapper: HTMLElement;
let pendingMove: ((e: PointerEvent) => void) | undefined;

function clearPendingMove() {
	if (!pendingMove) return;
	document.removeEventListener("pointermove", pendingMove);
	pendingMove = undefined;
}

onMount(() => {
	mode = getStoredTheme();
	// Follow the system scheme while in auto mode
	const query = matchMedia("(prefers-color-scheme: dark)");
	const onChange = () => applyThemeToDocument(mode);
	query.addEventListener("change", onChange);
	// Follow a switch made in another tab
	const offStorage = onStoredSetting("theme", () => {
		mode = getStoredTheme();
		applyThemeToDocument(mode);
	});
	// During a root ViewTransition, clicks fall through to <html>; route hits on our controls
	const onFadeClick = (e: MouseEvent) => {
		if (
			e.target !== document.documentElement ||
			!document.documentElement.hasAttribute("data-theme-fade")
		)
			return;
		const hit = (el: HTMLElement | null): el is HTMLElement => {
			if (!el) return false;
			if (
				el.checkVisibility &&
				!el.checkVisibility({ visibilityProperty: true, opacityProperty: true })
			)
				return false;
			const style = getComputedStyle(el);
			if (style.visibility === "hidden" || style.pointerEvents === "none")
				return false;
			const rect = el.getBoundingClientRect();
			return (
				rect.width > 0 &&
				rect.height > 0 &&
				e.clientX >= rect.left &&
				e.clientX <= rect.right &&
				e.clientY >= rect.top &&
				e.clientY <= rect.bottom
			);
		};
		const switchBtn =
			wrapper.querySelector<HTMLButtonElement>("#scheme-switch");
		if (hit(switchBtn)) {
			switchBtn.click();
			return;
		}
		const panel = wrapper.querySelector<HTMLElement>("#light-dark-panel");
		if (panel && !panel.classList.contains("float-panel-closed")) {
			for (const btn of panel.querySelectorAll<HTMLButtonElement>(
				"[role='radio']",
			)) {
				if (hit(btn)) {
					btn.click();
					return;
				}
			}
		}
	};
	document.addEventListener("click", onFadeClick);
	return () => {
		clearPendingMove();
		query.removeEventListener("change", onChange);
		document.removeEventListener("click", onFadeClick);
		offStorage();
	};
});

function switchScheme(newMode: LIGHT_DARK_MODE) {
	mode = newMode;
	setTheme(newMode);
}

function toggleScheme() {
	switchScheme(seq[(seq.indexOf(mode) + 1) % seq.length]);
}

function showPanel() {
	clearPendingMove();
	const panel = document.querySelector("#light-dark-panel");
	panel?.classList.remove("float-panel-closed");
}

function closePanel() {
	clearPendingMove();
	document
		.querySelector("#light-dark-panel")
		?.classList.add("float-panel-closed");
}

// The crossfade overlay steals hover; decide on the first move after it ends
function hidePanel() {
	const root = document.documentElement;
	if (!root.hasAttribute("data-theme-fade")) {
		closePanel();
		return;
	}
	clearPendingMove();
	pendingMove = (e: PointerEvent) => {
		if (root.hasAttribute("data-theme-fade")) return;
		clearPendingMove();
		if (!wrapper.contains(e.target as Node)) closePanel();
	};
	document.addEventListener("pointermove", pendingMove);
}
</script>

<!-- z-50 make the panel higher than other float panels -->
<div
    class="relative z-50"
    bind:this={wrapper}
    onmouseleave={hidePanel}
    onfocusout={(e) => {
        if (!wrapper.contains(e.relatedTarget as Node | null)) closePanel();
    }}
>
    <button
        aria-label="Light/Dark Mode"
        class="relative btn-plain scale-animation rounded-lg h-11 w-11 press"
        id="scheme-switch"
        onclick={toggleScheme}
        onmouseenter={showPanel}
    >
        <div class="absolute" class:opacity-0={mode !== LIGHT_MODE}>
            <Icon icon={icons["material-symbols:wb-sunny-outline-rounded"]} class="icon-5"></Icon>
        </div>
        <div class="absolute" class:opacity-0={mode !== DARK_MODE}>
            <Icon icon={icons["material-symbols:dark-mode-outline-rounded"]} class="icon-5"></Icon>
        </div>
        <div class="absolute" class:opacity-0={mode !== AUTO_MODE}>
            <Icon icon={icons["material-symbols:radio-button-partial-outline"]} class="icon-5"></Icon>
        </div>
    </button>

    <div id="light-dark-panel" class="hidden lg:block absolute transition-panel float-panel-closed top-11 -right-2 pt-5" >
        <div class="card-base float-panel p-2" role="radiogroup" aria-label="主题选择">
            <button class="flex transition-ui whitespace-nowrap items-center !justify-start w-full btn-plain scale-animation rounded-lg h-9 px-3 font-medium press mb-0.5"
                    class:current-theme-btn={mode === LIGHT_MODE}
                    role="radio"
                    aria-checked={mode === LIGHT_MODE}
                    onclick={() => switchScheme(LIGHT_MODE)}
            >
                <Icon icon={icons["material-symbols:wb-sunny-outline-rounded"]} class="icon-5 mr-3"></Icon>
                {i18n(I18nKey.lightMode)}
            </button>
            <button class="flex transition-ui whitespace-nowrap items-center !justify-start w-full btn-plain scale-animation rounded-lg h-9 px-3 font-medium press mb-0.5"
                    class:current-theme-btn={mode === DARK_MODE}
                    role="radio"
                    aria-checked={mode === DARK_MODE}
                    onclick={() => switchScheme(DARK_MODE)}
            >
                <Icon icon={icons["material-symbols:dark-mode-outline-rounded"]} class="icon-5 mr-3"></Icon>
                {i18n(I18nKey.darkMode)}
            </button>
            <button class="flex transition-ui whitespace-nowrap items-center !justify-start w-full btn-plain scale-animation rounded-lg h-9 px-3 font-medium press"
                    class:current-theme-btn={mode === AUTO_MODE}
                    role="radio"
                    aria-checked={mode === AUTO_MODE}
                    onclick={() => switchScheme(AUTO_MODE)}
            >
                <Icon icon={icons["material-symbols:radio-button-partial-outline"]} class="icon-5 mr-3"></Icon>
                {i18n(I18nKey.systemMode)}
            </button>
        </div>
    </div>
</div>
