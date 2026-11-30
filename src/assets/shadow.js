/* Cursor-reactive glow for the display surfaces styled in the "Display glow"
   block of style.css. The surfaces cast a cyan shadow that leans away from
   the cursor: the farther the pointer from an element, the larger the offset,
   up to ±3px at RANGE, and the blur grows from 11px to 13px with the same
   distance. On the element the offsets settle at 0. Coarse-pointer and
   reduced-motion users keep the static shadow. */
(function () {
  "use strict";

  // Keep in sync with the display glow block in style.css. The active/hover
  // variants listed there are subsets of these base selectors.
  const SELECTOR = [
    ".wordmark",
    ".top-link",
    ".sidebar-label",
    ".sidebar-link-category",
    ".sidebar-lang-switcher a",
    ".theme-toggle",
    ".site-title",
    ".page-title",
    ".entry-title",
    ".entry-title a",
    ".entry-body h2",
  ].join(",");

  const MAX_OFFSET = 3; // px
  const MIN_BLUR = 11; // px — resting blur on the element
  const MAX_BLUR = 13; // px — blur at RANGE
  const RANGE = 300; // px — distance at which offset and blur max out

  const hover = window.matchMedia("(hover: hover) and (pointer: fine)");
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

  let elements = [];
  let pointerX = 0;
  let pointerY = 0;
  let hasPointer = false;
  let frame = 0;

  function format(value) {
    const rounded = Math.round(value * 100) / 100;
    return (Object.is(rounded, -0) ? 0 : rounded) + "px";
  }

  // Signed gap to the element's nearest edge on one axis. Inside the span the
  // gap is zero, so the shadow rests under the text.
  function axisGap(pointer, min, max) {
    if (pointer < min) return pointer - min;
    if (pointer > max) return pointer - max;
    return 0;
  }

  function shadowOffset(gap) {
    // Negate so the shadow falls away from the cursor.
    const value = -(gap / RANGE) * MAX_OFFSET;
    return Math.max(-MAX_OFFSET, Math.min(MAX_OFFSET, value));
  }

  function shadowBlur(distance) {
    const reach = Math.min(1, distance / RANGE);
    return MIN_BLUR + (MAX_BLUR - MIN_BLUR) * reach;
  }

  function apply() {
    frame = 0;
    if (!hasPointer) return;
    // Read every rect before writing any style, so the loop costs one layout.
    const rects = elements.map((element) => element.getBoundingClientRect());
    for (let i = 0; i < elements.length; i++) {
      const rect = rects[i];
      const gapX = axisGap(pointerX, rect.left, rect.right);
      const gapY = axisGap(pointerY, rect.top, rect.bottom);
      const element = elements[i];
      element.style.setProperty("--shadow-x", format(shadowOffset(gapX)));
      element.style.setProperty("--shadow-y", format(shadowOffset(gapY)));
      element.style.setProperty("--shadow-blur", format(shadowBlur(Math.hypot(gapX, gapY))));
    }
  }

  function schedule() {
    if (!frame) frame = requestAnimationFrame(apply);
  }

  function reset() {
    hasPointer = false;
    if (frame) {
      cancelAnimationFrame(frame);
      frame = 0;
    }
    for (const element of elements) {
      element.style.removeProperty("--shadow-x");
      element.style.removeProperty("--shadow-y");
      element.style.removeProperty("--shadow-blur");
    }
  }

  function onPointerMove(event) {
    pointerX = event.clientX;
    pointerY = event.clientY;
    hasPointer = true;
    schedule();
  }

  function onPointerOut(event) {
    // relatedTarget is null when the pointer leaves the document entirely.
    if (!event.relatedTarget) reset();
  }

  function onScrollOrResize() {
    if (hasPointer) schedule();
  }

  // Focus can leave without a pointerout (e.g. Cmd-Tab), which would freeze
  // the last offsets. Put the shadow back at rest instead.
  function onVisibilityChange() {
    if (document.hidden) reset();
  }

  function enabled() {
    return hover.matches && !reducedMotion.matches;
  }

  function sync() {
    if (!enabled()) {
      reset();
      elements = [];
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerout", onPointerOut);
      window.removeEventListener("pointercancel", reset);
      window.removeEventListener("blur", reset);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      document.removeEventListener("scroll", onScrollOrResize, true);
      window.removeEventListener("resize", onScrollOrResize);
      return;
    }
    elements = Array.from(document.querySelectorAll(SELECTOR));
    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("pointerout", onPointerOut, { passive: true });
    window.addEventListener("pointercancel", reset, { passive: true });
    window.addEventListener("blur", reset);
    document.addEventListener("visibilitychange", onVisibilityChange);
    // Capture catches scrolls inside the sidebar and content panes too.
    document.addEventListener("scroll", onScrollOrResize, { passive: true, capture: true });
    window.addEventListener("resize", onScrollOrResize, { passive: true });
  }

  hover.addEventListener("change", sync);
  reducedMotion.addEventListener("change", sync);
  sync();
})();
