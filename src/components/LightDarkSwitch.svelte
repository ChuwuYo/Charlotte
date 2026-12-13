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
let releaseFrame = 0;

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
	// Release the hover lock after 2 frames so ::view-transition teardown and :hover settle
	const onFadeEnd = () => {
		cancelAnimationFrame(releaseFrame);
		releaseFrame = requestAnimationFrame(() => {
			releaseFrame = requestAnimationFrame(() => {
				if (!document.documentElement.hasAttribute("data-theme-fade"))
					delete wrapper.dataset.keepOpen;
			});
		});
	};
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
			e.stopImmediatePropagation();
			switchBtn.click();
			return;
		}
		const panel = wrapper.querySelector<HTMLElement>("#light-dark-panel");
		if (panel && getComputedStyle(panel).visibility !== "hidden") {
			for (const btn of panel.querySelectorAll<HTMLButtonElement>(
				"[role='radio']",
			)) {
				if (hit(btn)) {
					e.stopImmediatePropagation();
					btn.click();
					return;
				}
			}
		}
	};
	const onKeyDown = (e: KeyboardEvent) => {
		if (e.key !== "Escape") return;
		const activeInWrapper = wrapper.contains(document.activeElement);
		if (
			!activeInWrapper &&
			!wrapper.matches(":hover") &&
			!wrapper.hasAttribute("data-keep-open")
		)
			return;
		wrapper.dataset.dismissed = "";
		delete wrapper.dataset.keepOpen;
		const panel = wrapper.querySelector("#light-dark-panel");
		if (panel?.contains(document.activeElement)) {
			wrapper.querySelector<HTMLButtonElement>("#scheme-switch")?.focus();
		}
	};
	document.addEventListener("theme-fade:end", onFadeEnd);
	document.addEventListener("click", onFadeClick, true);
	document.addEventListener("keydown", onKeyDown);
	return () => {
		cancelAnimationFrame(releaseFrame);
		query.removeEventListener("change", onChange);
		document.removeEventListener("theme-fade:end", onFadeEnd);
		document.removeEventListener("click", onFadeClick, true);
		document.removeEventListener("keydown", onKeyDown);
		offStorage();
	};
});

function switchScheme(newMode: LIGHT_DARK_MODE) {
	const hadFade = document.documentElement.hasAttribute("data-theme-fade");
	const hovered = wrapper?.matches(":hover");
	// Keep the hover panel steady while ::view-transition temporarily steals :hover
	if (hovered) wrapper.dataset.keepOpen = "";
	mode = newMode;
	setTheme(newMode);
	if (document.documentElement.hasAttribute("data-theme-fade")) {
		cancelAnimationFrame(releaseFrame);
	} else if (!hadFade && hovered) {
		cancelAnimationFrame(releaseFrame);
		delete wrapper.dataset.keepOpen;
	}
}

function toggleScheme() {
	switchScheme(seq[(seq.indexOf(mode) + 1) % seq.length]);
}

function onFocusOut(e: FocusEvent) {
	if (!wrapper.contains(e.relatedTarget as Node | null))
		delete wrapper.dataset.dismissed;
}

function onMouseLeave() {
	delete wrapper.dataset.dismissed;
}
</script>

<!-- z-50 make the panel higher than other float panels -->
<div
    class="theme-switch relative z-50"
    bind:this={wrapper}
    onfocusout={onFocusOut}
    onmouseleave={onMouseLeave}
>
    <button
        type="button"
        aria-label="Light/Dark Mode"
        class="relative btn-plain scale-animation rounded-lg h-11 w-11 press"
        id="scheme-switch"
        onclick={toggleScheme}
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

    <div id="light-dark-panel" class="theme-panel hidden lg:block absolute top-11 -right-2 pt-5">
        <div class="card-base bg-(--float-panel-bg) shadow-xl dark:shadow-none p-2" role="radiogroup" aria-label="主题选择">
            <button type="button"
                    class="flex transition-ui whitespace-nowrap items-center !justify-start w-full btn-plain scale-animation rounded-lg h-9 px-3 font-medium press mb-0.5"
                    class:current-theme-btn={mode === LIGHT_MODE}
                    role="radio"
                    aria-checked={mode === LIGHT_MODE}
                    onclick={() => switchScheme(LIGHT_MODE)}
            >
                <Icon icon={icons["material-symbols:wb-sunny-outline-rounded"]} class="icon-5 mr-3"></Icon>
                {i18n(I18nKey.lightMode)}
            </button>
            <button type="button"
                    class="flex transition-ui whitespace-nowrap items-center !justify-start w-full btn-plain scale-animation rounded-lg h-9 px-3 font-medium press mb-0.5"
                    class:current-theme-btn={mode === DARK_MODE}
                    role="radio"
                    aria-checked={mode === DARK_MODE}
                    onclick={() => switchScheme(DARK_MODE)}
            >
                <Icon icon={icons["material-symbols:dark-mode-outline-rounded"]} class="icon-5 mr-3"></Icon>
                {i18n(I18nKey.darkMode)}
            </button>
            <button type="button"
                    class="flex transition-ui whitespace-nowrap items-center !justify-start w-full btn-plain scale-animation rounded-lg h-9 px-3 font-medium press"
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

<style>
.theme-panel {
    opacity: 0;
    pointer-events: none;
    visibility: hidden;
    transition-property: opacity, visibility;
    transition-timing-function: var(--ease-standard);
    transition-duration: var(--duration-fast), 0s;
    transition-delay: 0s, var(--duration-fast);
}

@media (hover: hover) {
    :global(#navbar-wrapper:not(.navbar-hidden)) .theme-switch:not(:global([data-dismissed])):hover .theme-panel,
    :global(#navbar-wrapper:not(.navbar-hidden)) .theme-switch:not(:global([data-dismissed])):global([data-keep-open]) .theme-panel {
        opacity: 1;
        pointer-events: auto;
        visibility: visible;
        transition-delay: 0s, 0s;
    }
}

:global(#navbar-wrapper:not(.navbar-hidden)) .theme-switch:not(:global([data-dismissed])):has(:focus-visible) .theme-panel {
    opacity: 1;
    pointer-events: auto;
    visibility: visible;
    transition-delay: 0s, 0s;
}
</style>
