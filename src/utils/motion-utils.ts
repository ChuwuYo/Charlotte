// Shared motion primitives: reduced-motion query, CSS duration tokens,
// double-rAF paint commit, and leak-proof transition completion.

let reducedMotionQuery: MediaQueryList | undefined;

export function prefersReducedMotion(): boolean {
	if (typeof window === "undefined" || typeof matchMedia !== "function")
		return false;
	reducedMotionQuery ??= matchMedia("(prefers-reduced-motion: reduce)");
	return reducedMotionQuery.matches;
}

// Parse a CSS time custom property on <html> ("700ms" or "0.7s") into milliseconds
export function readCssMs(token: string, fallbackMs = 0): number {
	if (typeof document === "undefined") return fallbackMs;
	const raw = getComputedStyle(document.documentElement)
		.getPropertyValue(token)
		.trim();
	const match = /^(\d*\.?\d+)(ms|s)$/i.exec(raw);
	if (!match) return fallbackMs;
	const value = Number.parseFloat(match[1]);
	if (!Number.isFinite(value)) return fallbackMs;
	return match[2].toLowerCase() === "ms" ? value : value * 1000;
}

// Run callback after two animation frames so initial styles commit before re-enabling transitions
export function nextPaint(callback: () => void): () => void {
	let cancelled = false;
	let inner = 0;
	const outer = requestAnimationFrame(() => {
		if (cancelled) return;
		inner = requestAnimationFrame(() => {
			if (!cancelled) callback();
		});
	});
	return () => {
		cancelled = true;
		cancelAnimationFrame(outer);
		cancelAnimationFrame(inner);
	};
}

// Invoke onDone once when el finishes (or cancels) transitioning propertyName,
// with a timeout fallback if the transition never starts or fires.
export function afterTransition(
	el: HTMLElement,
	propertyName: string,
	fallbackMs: number,
	onDone: () => void,
): () => void {
	let settled = false;
	let timer = 0;

	const cleanup = () => {
		clearTimeout(timer);
		timer = 0;
		el.removeEventListener("transitionend", onEvent);
		el.removeEventListener("transitioncancel", onEvent);
	};

	const finish = () => {
		if (settled) return;
		settled = true;
		cleanup();
		onDone();
	};

	const onEvent = (e: TransitionEvent) => {
		if (e.target !== el || e.propertyName !== propertyName) return;
		finish();
	};

	el.addEventListener("transitionend", onEvent);
	el.addEventListener("transitioncancel", onEvent);
	timer = window.setTimeout(finish, fallbackMs);

	return () => {
		settled = true;
		cleanup();
	};
}
