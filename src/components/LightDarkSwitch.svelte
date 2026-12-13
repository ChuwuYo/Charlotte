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

let mode: LIGHT_DARK_MODE = $state(AUTO_MODE);
let triggerBtn: HTMLButtonElement;
let panelEl: HTMLDivElement;
let fallbackCleanup: AbortController | undefined;

const supportsAnchor = () =>
	typeof CSS !== "undefined" &&
	CSS.supports("anchor-name", "--a") &&
	CSS.supports("top", "anchor(bottom)");

function hidePopover() {
	if (
		typeof panelEl?.hidePopover === "function" &&
		panelEl.matches(":popover-open")
	)
		panelEl.hidePopover();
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
	return () => {
		fallbackCleanup?.abort();
		query.removeEventListener("change", onChange);
		offStorage();
	};
});

function selectScheme(newMode: LIGHT_DARK_MODE) {
	hidePopover();
	mode = newMode;
	setTheme(newMode);
}

// Fallback positioning for browsers without CSS Anchor Positioning
function onBeforeToggle(e: ToggleEvent) {
	fallbackCleanup?.abort();
	fallbackCleanup = undefined;
	if (e.newState !== "open" || supportsAnchor()) return;
	const rect = triggerBtn.getBoundingClientRect();
	panelEl.style.setProperty("--popover-top", `${rect.bottom + 20}px`);
	panelEl.style.setProperty(
		"--popover-right",
		`${Math.max(8, document.documentElement.clientWidth - rect.right)}px`,
	);
	fallbackCleanup = new AbortController();
	const { signal } = fallbackCleanup;
	addEventListener("resize", hidePopover, { signal });
	addEventListener("scroll", hidePopover, { passive: true, signal });
}
</script>

<div class="relative z-50">
    <button
        type="button"
        aria-label="Light/Dark Mode"
        popovertarget="light-dark-panel"
        class="relative btn-plain scale-animation rounded-lg h-11 w-11 press"
        id="scheme-switch"
        bind:this={triggerBtn}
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

    <div
        id="light-dark-panel"
        popover="auto"
        class="theme-popover"
        bind:this={panelEl}
        onbeforetoggle={onBeforeToggle}
    >
        <div class="card-base float-panel p-2" role="radiogroup" aria-label="主题选择">
            <button type="button"
                    class="flex transition-ui whitespace-nowrap items-center !justify-start w-full btn-plain scale-animation rounded-lg h-9 px-3 font-medium press mb-0.5"
                    class:current-theme-btn={mode === LIGHT_MODE}
                    role="radio"
                    aria-checked={mode === LIGHT_MODE}
                    onclick={() => selectScheme(LIGHT_MODE)}
            >
                <Icon icon={icons["material-symbols:wb-sunny-outline-rounded"]} class="icon-5 mr-3"></Icon>
                {i18n(I18nKey.lightMode)}
            </button>
            <button type="button"
                    class="flex transition-ui whitespace-nowrap items-center !justify-start w-full btn-plain scale-animation rounded-lg h-9 px-3 font-medium press mb-0.5"
                    class:current-theme-btn={mode === DARK_MODE}
                    role="radio"
                    aria-checked={mode === DARK_MODE}
                    onclick={() => selectScheme(DARK_MODE)}
            >
                <Icon icon={icons["material-symbols:dark-mode-outline-rounded"]} class="icon-5 mr-3"></Icon>
                {i18n(I18nKey.darkMode)}
            </button>
            <button type="button"
                    class="flex transition-ui whitespace-nowrap items-center !justify-start w-full btn-plain scale-animation rounded-lg h-9 px-3 font-medium press"
                    class:current-theme-btn={mode === AUTO_MODE}
                    role="radio"
                    aria-checked={mode === AUTO_MODE}
                    onclick={() => selectScheme(AUTO_MODE)}
            >
                <Icon icon={icons["material-symbols:radio-button-partial-outline"]} class="icon-5 mr-3"></Icon>
                {i18n(I18nKey.systemMode)}
            </button>
        </div>
    </div>
</div>

<style>
#scheme-switch {
    anchor-name: --scheme-switch;
}

.theme-popover {
    position: fixed;
    inset: auto;
    margin: 0;
    padding: 0;
    border: 0;
    background: transparent;
    color: inherit;
    overflow: visible;
    pointer-events: none;
    top: var(--popover-top, 5.25rem);
    right: var(--popover-right, 1rem);
    opacity: 0;
    translate: 0 -4px;
    transition:
        opacity var(--duration-fast) var(--ease-standard),
        translate var(--duration-fast) var(--ease-standard),
        overlay var(--duration-fast) allow-discrete,
        display var(--duration-fast) allow-discrete;
}

@supports (anchor-name: --a) and (top: anchor(bottom)) {
    .theme-popover {
        position-anchor: --scheme-switch;
        top: calc(anchor(bottom) + 1.25rem);
        right: auto;
        inset-inline-end: anchor(end);
    }
}

.theme-popover:popover-open {
    pointer-events: auto;
    opacity: 1;
    translate: 0 0;
}

@starting-style {
    .theme-popover:popover-open {
        opacity: 0;
        translate: 0 -4px;
    }
}

@media (prefers-reduced-motion: reduce) {
    .theme-popover {
        transition: none;
        translate: none;
    }
}
</style>
