// Banner typewriter and synced author caption

type SubtitleEntry = {
	text: string;
	author?: string;
};

const COMPLETE_EXTRA_DELAY = 2000;
const DELETE_PAUSE_DELAY = 2000;
const AUTHOR_DISPLAY_TIME = 4000;
const AUTHOR_CLEAR_DELAY = 1200;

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
	private authorElement: HTMLElement | null;
	private entries: SubtitleEntry[];
	private shuffledIndices: number[] = [];
	private typeSpeed: number;
	private deleteSpeed: number;
	private delay: number;
	private startDelay: number;
	private currentText = "";
	private wordIndex = 0;
	private isDeleting = false;
	private waiting = false;
	private offscreen = false;
	private hideAuthorTimeout = 0;
	private clearAuthorTimeout = 0;
	private authorToken = 0;

	constructor(
		element: HTMLElement,
		entries: SubtitleEntry[],
		authorElement: HTMLElement | null,
	) {
		this.element = element;
		this.authorElement = authorElement;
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
			window.setTimeout(() => this.tick(), this.startDelay);
		} else {
			this.tick();
		}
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
		if (!this.waiting || this.hidden()) return;
		this.waiting = false;
		this.tick();
	}

	private showAuthor(index: number) {
		const author = this.entries[index]?.author?.trim();
		if (!this.authorElement || !author) return;

		const token = ++this.authorToken;
		clearTimeout(this.hideAuthorTimeout);
		clearTimeout(this.clearAuthorTimeout);
		this.authorElement.textContent = `—— 「 ${author} 」`;

		requestAnimationFrame(() => {
			requestAnimationFrame(() => {
				if (token !== this.authorToken) return;
				this.authorElement?.classList.add("show-author");
			});
		});

		this.hideAuthorTimeout = window.setTimeout(
			() => this.hideAuthor(),
			AUTHOR_DISPLAY_TIME,
		);
	}

	private hideAuthor() {
		if (!this.authorElement) return;
		++this.authorToken;
		clearTimeout(this.hideAuthorTimeout);
		clearTimeout(this.clearAuthorTimeout);
		this.authorElement.classList.remove("show-author");
		this.clearAuthorTimeout = window.setTimeout(() => {
			if (
				this.authorElement &&
				!this.authorElement.classList.contains("show-author")
			) {
				this.authorElement.textContent = "";
			}
		}, AUTHOR_CLEAR_DELAY);
	}

	private tick() {
		if (!this.element.isConnected) return;
		if (this.hidden()) {
			this.waiting = true;
			return;
		}
		const pos = this.wordIndex % this.shuffledIndices.length;
		const actualIndex = this.shuffledIndices[pos];
		const fullText = this.entries[actualIndex].text;
		const chars = graphemes(fullText);
		const typed = graphemes(this.currentText).length;

		if (!this.isDeleting && typed < chars.length) {
			this.currentText = chars.slice(0, typed + 1).join("");
			this.element.textContent = this.currentText;
			const speed = isCJKCharacter(chars[typed])
				? this.typeSpeed * 2
				: this.typeSpeed;
			requestAnimationFrame(() => {
				window.setTimeout(() => this.tick(), speed);
			});
		} else if (!this.isDeleting && this.currentText === fullText) {
			this.showAuthor(actualIndex);
			this.isDeleting = true;
			window.setTimeout(() => this.tick(), this.delay + COMPLETE_EXTRA_DELAY);
		} else if (this.isDeleting && typed > 0) {
			const charToDelete = chars[typed - 1];
			this.currentText = chars.slice(0, typed - 1).join("");
			this.element.textContent = this.currentText;
			const speed = isCJKCharacter(charToDelete)
				? this.deleteSpeed * 2
				: this.deleteSpeed;
			window.setTimeout(() => this.tick(), speed);
		} else if (this.isDeleting && this.currentText === "") {
			this.isDeleting = false;
			this.wordIndex++;
			if (this.wordIndex % this.shuffledIndices.length === 0) {
				this.shuffleWords();
			}
			this.hideAuthor();
			window.setTimeout(() => this.tick(), DELETE_PAUSE_DELAY);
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
	new BannerTypewriter(textEl, entries, authorEl);
}
