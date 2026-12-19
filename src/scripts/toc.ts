// <table-of-contents>: highlights headings in view and keeps them scrolled into the TOC

import { nextPaint, prefersReducedMotion } from "@utils/motion-utils";

class TableOfContents extends HTMLElement {
	private tocEl: HTMLElement | null = null;
	private indicator: HTMLElement | null = null;
	private entries: HTMLAnchorElement[] = [];
	private sections: HTMLElement[] = [];
	private headings: HTMLElement[] = [];
	private indexById = new Map<string, number>();
	private active: boolean[] = [];
	private anchorTarget: HTMLElement | null = null;
	// Ends the wait for anchorTarget when the scroll stops or is taken over
	private anchorWait: AbortController | null = null;
	private frame = 0;
	private cancelPlacement: (() => void) | undefined;
	private bound = false;
	private observer = new IntersectionObserver((records) => {
		for (const r of records) {
			const idx = this.sections.indexOf(r.target as HTMLElement);
			if (idx >= 0) this.active[idx] = r.isIntersecting;
			if (r.isIntersecting && this.anchorTarget === r.target.firstElementChild)
				this.setAnchor(null);
		}
		if (!this.active.includes(true)) this.fallback();
		this.update();
	});
	// Repaints as soon as the TOC gets a box again (panel opened, breakpoint
	// crossed), before that frame is drawn
	private resize = new ResizeObserver(() => {
		cancelAnimationFrame(this.frame);
		this.render();
	});

	// Bound once the current DOM update finishes: a swap may insert the TOC
	// before the content whose headings it lists
	connectedCallback() {
		queueMicrotask(() => {
			if (this.isConnected && !this.bound) this.bind();
		});
	}

	private bind() {
		this.bound = true;
		this.sections = [];
		this.headings = [];
		this.indexById.clear();
		this.tocEl =
			this.closest<HTMLElement>(".collapsible-toc-inner") ??
			document.getElementById("toc-inner-wrapper");
		this.indicator = this.querySelector(".active-indicator");
		this.entries = [
			...this.querySelectorAll<HTMLAnchorElement>("a[href^='#']"),
		];
		this.entries.forEach((a, i) => {
			const id = decodeURIComponent(a.hash.slice(1));
			const heading = document.getElementById(id);
			const section = heading?.parentElement;
			if (!heading || !section) return;
			this.headings[i] = heading;
			this.sections[i] = section;
			this.indexById.set(id, i);
			this.observer.observe(section);
		});
		this.active = this.entries.map(() => false);
		this.tocEl?.addEventListener("click", this.onClick, { capture: true });
		if (this.tocEl) this.resize.observe(this.tocEl);
	}

	disconnectedCallback() {
		this.bound = false;
		cancelAnimationFrame(this.frame);
		this.cancelPlacement?.();
		this.cancelPlacement = undefined;
		this.indicator?.style.removeProperty("transition-property");
		this.setAnchor(null);
		this.observer.disconnect();
		this.resize.disconnect();
		this.tocEl?.removeEventListener("click", this.onClick, { capture: true });
	}

	private onClick = (e: Event) => {
		const a = e
			.composedPath()
			.find((el): el is HTMLAnchorElement => el instanceof HTMLAnchorElement);
		if (!a) return;
		const idx = this.indexById.get(decodeURIComponent(a.hash.slice(1)));
		// A section already in view gets no new intersection to clear the target
		this.setAnchor(
			idx === undefined || this.active[idx] ? null : this.headings[idx],
		);
	};

	// While scrolling to a clicked entry the TOC holds still. User input or the
	// end of the scroll lets it follow the page again, even if the target
	// section never came into view
	private setAnchor(target: HTMLElement | null) {
		this.anchorWait?.abort();
		this.anchorWait = null;
		this.anchorTarget = target;
		if (!target) return;
		const wait = new AbortController();
		this.anchorWait = wait;
		const release = () => {
			if (this.anchorWait !== wait) return;
			this.setAnchor(null);
			this.update();
		};
		const opts = { passive: true, signal: wait.signal };
		for (const type of ["wheel", "touchstart", "pointerdown", "keydown"])
			addEventListener(type, release, opts);
		document.addEventListener("scrollend", release, opts);
	}

	// Sections partly on screen when none intersect yet
	private fallback() {
		const h = innerHeight;
		for (const [i, s] of this.sections.entries()) {
			if (!s) continue;
			const { top, bottom } = s.getBoundingClientRect();
			if (top > h) break;
			if (
				(top > 0 && top < h) ||
				(bottom > 0 && bottom < h) ||
				(top < 0 && bottom > h)
			)
				this.active[i] = true;
		}
	}

	update = () => {
		cancelAnimationFrame(this.frame);
		this.frame = requestAnimationFrame(this.render);
	};

	private render = () => {
		const tocEl = this.tocEl;
		// Not rendered (display: none): nothing to measure or scroll
		if (!tocEl?.getClientRects().length) return;

		// Phase 1: compute active range and batch all geometry reads before mutating the DOM
		let min = -1;
		let max = -1;
		for (let i = 0; i < this.entries.length; i++) {
			if (this.active[i]) {
				if (min < 0) min = i;
				max = i;
			}
		}

		let indicatorTop = 0;
		let indicatorHeight = 0;
		let scrollTarget: number | undefined;

		if (min >= 0) {
			const first = this.entries[min];
			const last = this.entries[max];
			const tocRect = tocEl.getBoundingClientRect();
			const firstRect = first.getBoundingClientRect();
			const lastRect = last.getBoundingClientRect();
			const base = tocRect.top - tocEl.scrollTop;
			indicatorTop = firstRect.top - base;
			indicatorHeight = lastRect.bottom - base - indicatorTop;

			if (!this.anchorTarget) {
				const h = tocEl.clientHeight;
				const span = lastRect.bottom - firstRect.top;
				scrollTarget =
					span < 0.9 * h ? first.offsetTop - 32 : last.offsetTop - h * 0.8;
			}
		}

		// Phase 2: apply all class/style writes and scroll
		for (let i = 0; i < this.entries.length; i++) {
			this.entries[i].classList.toggle("visible", this.active[i]);
		}

		if (this.indicator) {
			if (min < 0) {
				this.indicator.style.opacity = "0";
			} else {
				const positioned = Boolean(this.indicator.style.translate);
				this.indicator.style.translate = `0 ${indicatorTop}px`;
				this.indicator.style.height = `${indicatorHeight}px`;
				this.indicator.style.opacity = "";
				// First placement fades in at the target heading instead of sliding from top: 0
				if (!positioned) {
					this.cancelPlacement?.();
					this.indicator.style.transitionProperty = "opacity";
					this.cancelPlacement = nextPaint(() => {
						this.cancelPlacement = undefined;
						this.indicator?.style.removeProperty("transition-property");
					});
				}
			}
		}

		if (scrollTarget !== undefined) {
			tocEl.scrollTo({
				top: scrollTarget,
				behavior: prefersReducedMotion() ? "instant" : "smooth",
			});
		}
	};
}

export function initToc(): void {
	if (!customElements.get("table-of-contents"))
		customElements.define("table-of-contents", TableOfContents);
}
