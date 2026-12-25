# TODO

Items that are deliberately left alone for now. They are not permanent decisions: each one needs observation before it is changed.

## Banner layout

- [ ] `vh` / `svh` mix: banner height uses `vh` (e.g. `70vh`) while the offset uses `35svh`. Check mobile address-bar behavior before unifying units.
- [ ] `Navbar.astro` `-top-8` filler: helper for the onload animation. Re-evaluate if the navbar animation changes.
- [ ] `round(nearest, …, 2px)` even-height rounding on `#banner-wrapper`: keep unless the layout changes.
- [ ] Do not rely on `overflow-clip-margin` (not Baseline).
- [ ] If a 1px seam above the navbar ever returns, scale only inside the `<img>`; do not change wrapper geometry.

## Banner text

- [ ] `blend: "plus-lighter"` (dual-layer vibrancy) is opt-in; the template default stays `"normal"`. Revisit making it the default after it has run on real blogs with various banners.

## Sync

- [ ] After the banner PRs are merged, sync them to ChuwuBlog (`e:\1Chuwu\WEB\ChuwuBlog`) and verify there: no 1px seam above the navbar at fractional DPR, and the banner text mode set in the blog's own config.
