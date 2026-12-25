// Banner typewriter and synced author caption

import { afterTransition, nextPaint } from "@utils/motion-utils";

type SubtitleEntry = {
	text: string;
	author?: string;
};

const COMPLETE_EXTRA_DELAY = 2000;
const DELETE_PAUSE_DELAY = 2000;
const AUTHOR_DISPLAY_TIME = 4000;
const AUTHOR_CLEAR_FALLBACK_MS = 1300;

// Split by grapheme so flags and ZWJ emoji appear whole; code points without Intl.Segmenter
const segmenter =
	typeof Intl.Segmenter === "function" ? new Intl.Segmenter() : undefined;
const graphemes = (text: string): string[] =>
	segmenter
		? Array.from(segmenter.segment(text), (s) => s.segment)
		: Array.from(text);

function isCJKCharacter(char: string): boolean {
	const code = char.codePointAt(0) ?? 0;
	return (
		(code >= 0x4e00 && code <= 0x9fff) ||
		(code >= 0x3400 && code <= 0x4dbf) ||
		(code >= 0x20000 && code <= 0x2a6df) ||
		(code >= 0x2a700 && code <= 0x2b73f) ||
		(code >= 0x2b740 && code <= 0x2b81f) ||
		(code >= 0x2b820 && code <= 0x2ceaf) ||
		(code >= 0x3040 && code <= 0x309f) ||
		(code >= 0x30a0 && code <= 0x30ff) ||
		(code >= 0xac00 && code <= 0xd7af)
	);
}

function parseIntAttr(value: string | undefined, fallback: number): number {
	const parsed = Number.parseInt(value ?? "", 10);
	return Number.isFinite(parsed) ? parsed : fallback;
}

class BannerTypewriter {
	private element: HTMLElement;
	private mirrorElement: HTMLElement | null;
	private authorElement: HTMLElement | null;
	private authorLayers: HTMLElement[];
	private entries: SubtitleEntry[];
	private shuffledIndices: number[] = [];
	private typeSpeed: number;
	private deleteSpeed: number;
	private delay: number;
	private startDelay: number;
	private activeEntryIndex = -1;
	private activeChars: string[] = [];
	private charCount = 0;
	private wordIndex = 0;
	private isDeleting = false;
	private waiting = false;
	private offscreen = false;
	private tickTimer = 0;
	private hideAuthorTimeout = 0;
	private cancelAuthorReveal: (() => void) | undefined;
	private cancelAuthorClear: (() => void) | undefined;
	private authorToken = 0;

	constructor(
		element: HTMLElement,
		entries: SubtitleEntry[],
		authorElement: HTMLElement | null,
		mirrorElement: HTMLElement | null = null,
	) {
		this.element = element;
		this.mirrorElement = mirrorElement;
		this.authorElement = authorElement;
		this.authorLayers = authorElement
			? Array.from(authorElement.querySelectorAll<HTMLElement>(".author-layer"))
			: [];
		this.entries = entries;
		this.typeSpeed = parseIntAttr(element.dataset.typeSpeed, 100);
		this.deleteSpeed = parseIntAttr(element.dataset.deleteSpeed, 50);
		this.delay = parseIntAttr(element.dataset.delay, 2000);
		this.startDelay = parseIntAttr(element.dataset.startDelay, 0);

		if (this.entries.length === 0) return;

		this.shuffleWords();
		document.addEventListener("astro:after-swap", () => this.resume());
		document.addEventListener("visibilitychange", () => this.resume());

		// Scrolled out of view pauses like a background tab
		const overlay = element.closest(".banner-text-overlay");
		new IntersectionObserver(([entry]) => {
			this.offscreen = !entry.isIntersecting;
			overlay?.toggleAttribute("data-offscreen", this.offscreen);
			this.resume();
		}).observe(element.parentElement ?? element);

		if (this.startDelay > 0) {
			this.scheduleTick(this.startDelay);
		} else {
			this.tick();
		}
	}

	private scheduleTick(delayMs: number) {
		clearTimeout(this.tickTimer);
		this.tickTimer = window.setTimeout(() => {
			this.tickTimer = 0;
			this.tick();
		}, delayMs);
	}

	private shuffleWords() {
		const lastActual =
			this.shuffledIndices.length > 0
				? this.shuffledIndices[this.shuffledIndices.length - 1]
				: -1;

		this.shuffledIndices = Array.from(
			{ length: this.entries.length },
			(_, i) => i,
		);
		for (let i = this.shuffledIndices.length - 1; i > 0; i--) {
			const j = Math.floor(Math.random() * (i + 1));
			[this.shuffledIndices[i], this.shuffledIndices[j]] = [
				this.shuffledIndices[j],
				this.shuffledIndices[i],
			];
		}

		if (this.entries.length > 1 && this.shuffledIndices[0] === lastActual) {
			[this.shuffledIndices[0], this.shuffledIndices[1]] = [
				this.shuffledIndices[1],
				this.shuffledIndices[0],
			];
		}
	}

	private hidden(): boolean {
		const root = document.documentElement;
		return (
			document.hidden ||
			this.offscreen ||
			(root.classList.contains("enable-banner") &&
				!root.classList.contains("is-home"))
		);
	}

	private resume() {
		if (!this.waiting || this.tickTimer !== 0 || this.hidden()) return;
		this.waiting = false;
		this.tick();
	}

	private setQuoteText(value: string) {
		this.element.textContent = value;
		if (this.mirrorElement) {
			this.mirrorElement.textContent = value;
		}
	}

	private setAuthorText(value: string) {
		if (this.authorLayers.length > 0) {
			for (const layer of this.authorLayers) {
				layer.textContent = value;
			}
		} else if (this.authorElement) {
			this.authorElement.textContent = value;
		}
	}

	private showAuthor(index: number) {
		const author = this.entries[index]?.author?.trim();
		if (!this.authorElement || !author) return;

		const token = ++this.authorToken;
		clearTimeout(this.hideAuthorTimeout);
		this.cancelAuthorReveal?.();
		this.cancelAuthorClear?.();
		this.cancelAuthorClear = undefined;
		this.setAuthorText(`—— 「 ${author} 」`);

		this.cancelAuthorReveal = nextPaint(() => {
			this.cancelAuthorReveal = undefined;
			if (token !== this.authorToken) return;
			this.authorElement?.classList.add("show-author");
		});

		this.hideAuthorTimeout = window.setTimeout(
			() => this.hideAuthor(),
			AUTHOR_DISPLAY_TIME,
		);
	}

	private hideAuthor() {
		if (!this.authorElement) return;
		const authorEl = this.authorElement;
		++this.authorToken;
		clearTimeout(this.hideAuthorTimeout);
		this.cancelAuthorReveal?.();
		this.cancelAuthorReveal = undefined;
		this.cancelAuthorClear?.();
		authorEl.classList.remove("show-author");
		this.cancelAuthorClear = afterTransition(
			this.authorLayers[0] ?? authorEl,
			"opacity",
			AUTHOR_CLEAR_FALLBACK_MS,
			() => {
				this.cancelAuthorClear = undefined;
				if (!authorEl.classList.contains("show-author")) {
					this.setAuthorText("");
				}
			},
		);
	}

	private getChars(actualIndex: number): string[] {
		if (this.activeEntryIndex !== actualIndex) {
			this.activeEntryIndex = actualIndex;
			this.activeChars = graphemes(this.entries[actualIndex].text);
		}
		return this.activeChars;
	}

	private tick() {
		if (!this.element.isConnected) return;
		if (this.hidden()) {
			this.waiting = true;
			return;
		}
		const pos = this.wordIndex % this.shuffledIndices.length;
		const actualIndex = this.shuffledIndices[pos];
		const chars = this.getChars(actualIndex);

		if (!this.isDeleting && this.charCount < chars.length) {
			const nextChar = chars[this.charCount];
			this.charCount++;
			this.setQuoteText(chars.slice(0, this.charCount).join(""));
			const speed = isCJKCharacter(nextChar)
				? this.typeSpeed * 2
				: this.typeSpeed;
			this.scheduleTick(speed);
		} else if (!this.isDeleting && this.charCount === chars.length) {
			this.showAuthor(actualIndex);
			this.isDeleting = true;
			this.scheduleTick(this.delay + COMPLETE_EXTRA_DELAY);
		} else if (this.isDeleting && this.charCount > 0) {
			const charToDelete = chars[this.charCount - 1];
			this.charCount--;
			this.setQuoteText(chars.slice(0, this.charCount).join(""));
			const speed = isCJKCharacter(charToDelete)
				? this.deleteSpeed * 2
				: this.deleteSpeed;
			this.scheduleTick(speed);
		} else if (this.isDeleting && this.charCount === 0) {
			this.isDeleting = false;
			this.wordIndex++;
			if (this.wordIndex % this.shuffledIndices.length === 0) {
				this.shuffleWords();
			}
			this.hideAuthor();
			this.scheduleTick(DELETE_PAUSE_DELAY);
		}
	}
}

export function initBannerTypewriter(): void {
	const container = document.querySelector(".banner-text-container");
	if (!container) return;
	const textEl = container.querySelector<HTMLElement>(".typewriter-text");
	const dataEl = container.querySelector<HTMLScriptElement>(
		".banner-subtitles-data",
	);
	if (!textEl || !dataEl?.textContent) return;

	let entries: SubtitleEntry[] = [];
	try {
		const parsed = JSON.parse(dataEl.textContent);
		if (Array.isArray(parsed)) entries = parsed;
	} catch (error) {
		console.error("BannerTypewriter: Failed to parse subtitles", error);
		return;
	}

	const authorEl = container.querySelector<HTMLElement>(".typewriter-author");
	const mirrorEl = container.querySelector<HTMLElement>(
		".typewriter-text-mirror",
	);
	new BannerTypewriter(textEl, entries, authorEl, mirrorEl);
}
