/* Page-side wiring for the homepage flock. This file mounts and renders the
   canvas, follows the viewport, and drives the DOM-free simulation core. The
   flock maths lives in flock-core.js so Node can test it without a browser. */
(function () {
  "use strict";

  const layer = document.querySelector(".flock-layer");
  if (!layer) return;

  const canvas = layer.querySelector(".flock-canvas");
  if (!canvas || !window.FlockCore) return;

  const context = canvas.getContext("2d");
  if (!context) return;

  // No animation at all for reduced-motion visitors. The stylesheet also hides
  // the layer, so the guarantee holds before any script runs. The preference
  // is watched live in both directions.
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

  const settings = window.FlockCore.defaults;
  const SPRITE_SIZE = 32; // offscreen soft-edged disc

  let width = 0;
  let height = 0;
  let sprite = null;
  let simulation = null;
  let lastFrame = 0;
  let frameRequest = 0;
  let paused = false;
  let hidden = document.hidden;
  const pauseButton = document.querySelector(".flock-pause");

  // The pause choice follows the theme preference: the same try/catch around
  // local storage, under its own key, so a saved pause survives a visit.
  function storedPause() {
    try {
      return localStorage.getItem("flock-paused") === "true";
    } catch (e) {
      return false;
    }
  }

  function storePause(value) {
    try {
      localStorage.setItem("flock-paused", value ? "true" : "false");
    } catch (e) {}
  }

  // Last-resort palette, used only if the browser cannot report the live
  // --color-ink token. It mirrors the stylesheet values so the core never has
  // to own a colour; the token above remains the runtime source of truth.
  const FALLBACK_INK = { light: "#111", dark: "#e8e6e1" };

  function computedStyleValue(element, property) {
    return window.getComputedStyle(element).getPropertyValue(property).trim();
  }

  // Read the active theme's live ink token. The core's pure mapping is only
  // the fallback, so the stylesheet's tokens remain the runtime source of truth.
  function inkColour() {
    const value = computedStyleValue(document.documentElement, "--color-ink");
    return (
      value ||
      window.FlockCore.inkForTheme(
        document.documentElement.getAttribute("data-theme"),
        FALLBACK_INK
      )
    );
  }

  function buildSprite() {
    const offscreen = document.createElement("canvas");
    offscreen.width = SPRITE_SIZE;
    offscreen.height = SPRITE_SIZE;
    const spriteContext = offscreen.getContext("2d");
    const centre = SPRITE_SIZE / 2;

    // Fill with the ink colour as-is, then mask it with the soft radial
    // alpha. destination-in keeps the colour untouched, so any valid CSS
    // colour (hex, rgb(), named, oklch(), …) works without parsing.
    spriteContext.fillStyle = inkColour();
    spriteContext.fillRect(0, 0, SPRITE_SIZE, SPRITE_SIZE);

    const gradient = spriteContext.createRadialGradient(
      centre,
      centre,
      0,
      centre,
      centre,
      centre
    );
    gradient.addColorStop(0, "rgba(0, 0, 0, 1)");
    gradient.addColorStop(0.35, "rgba(0, 0, 0, 0.7)");
    gradient.addColorStop(1, "rgba(0, 0, 0, 0)");
    spriteContext.globalCompositeOperation = "destination-in";
    spriteContext.fillStyle = gradient;
    spriteContext.fillRect(0, 0, SPRITE_SIZE, SPRITE_SIZE);
    spriteContext.globalCompositeOperation = "source-over";
    return offscreen;
  }

  function measure() {
    // Cap the backing store at 2 device pixels per CSS pixel.
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = Math.max(1, Math.round(width * dpr));
    canvas.height = Math.max(1, Math.round(height * dpr));
    context.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (simulation) simulation.resize(width, height);
  }

  // Defined once so the frame loop passes the same function every frame and
  // allocates nothing while drawing.
  function drawCell(x, y, index, scale, alpha) {
    const size = settings.cellSize * scale;
    if (size < 0.4) return;
    context.globalAlpha = alpha;
    context.drawImage(sprite, x - size / 2, y - size / 2, size, size);
  }

  function draw() {
    context.clearRect(0, 0, width, height);
    simulation.eachPosition(drawCell);
    context.globalAlpha = 1;
  }

  function tick(now) {
    if (!simulation) {
      frameRequest = 0;
      return;
    }
    // Keep the clock current while paused too, so resuming continues from the
    // held frame without a jump.
    const elapsed = lastFrame ? (now - lastFrame) / 1000 : 0;
    lastFrame = now;
    if (!paused && !hidden) {
      simulation.step(elapsed);
      draw();
    }
    frameRequest = window.requestAnimationFrame(tick);
  }

  function startLoop() {
    if (!simulation || hidden) return;
    if (!frameRequest) frameRequest = window.requestAnimationFrame(tick);
  }

  function stopLoop() {
    if (!frameRequest) return;
    window.cancelAnimationFrame(frameRequest);
    frameRequest = 0;
  }

  function setPaused(value) {
    paused = value;
    if (simulation) {
      if (paused) simulation.pause();
      else simulation.resume();
    }
    if (pauseButton) pauseButton.setAttribute("aria-pressed", String(paused));
  }

  // The control is only meaningful while the flock is actually running and
  // the tab is visible. A paused flock keeps the control so it can resume.
  function syncPauseButton() {
    if (!pauseButton) return;
    const visible = !!simulation && !hidden && !reducedMotion.matches;
    if (visible) pauseButton.hidden = false;
    else pauseButton.hidden = true;
    pauseButton.setAttribute("aria-pressed", String(paused));
  }

  // The cloud is formed synchronously before the first paint. Restart the
  // stylesheet's fade afterwards, so the visitor never sees the cells gather.
  function restartFade() {
    if (typeof layer.getAnimations !== "function") return;
    const animations = layer.getAnimations();
    for (let i = 0; i < animations.length; i++) {
      animations[i].currentTime = 0;
    }
  }

  // Build the animation from nothing. Used on load and whenever reduced motion
  // is turned back off while the page is open.
  function start() {
    if (simulation || reducedMotion.matches) return;

    measure();
    sprite = buildSprite();

    const smallScreen = window.matchMedia("(max-width: 768px)").matches;
    simulation = window.FlockCore.create({
      // Mix the clock with a random value so two runs started in the same
      // millisecond (for example by the reshuffle button) still differ.
      seed: (Date.now() + Math.floor(Math.random() * 0x100000000)) >>> 0,
      width: width,
      height: height,
      count: smallScreen ? settings.countSmall : settings.countDesktop,
      smallScreen: smallScreen,
    });
    simulation.warmUp(settings.warmUpSeconds);

    hidden = document.hidden;
    simulation.setHidden(hidden);

    // Draw the held frame before revealing anything, so a remembered pause
    // opens on a formed flock rather than an empty layer.
    paused = storedPause();
    if (paused) simulation.pause();
    draw();

    restartFade();

    // The control is revealed only once the animation can actually run and
    // the tab is visible. Its saved choice is honoured again after a rebuild.
    syncPauseButton();

    lastFrame = 0;
    if (!hidden) frameRequest = window.requestAnimationFrame(tick);

    layer.dataset.running = "true";
    window.dispatchEvent(new CustomEvent("flock:started"));
  }

  // Rebuild the simulation with the current tuning values. Used by the
  // temporary tuning panel for the controls that cannot change in place.
  function restart() {
    if (reducedMotion.matches) return;
    stopLoop();
    if (simulation) {
      simulation.pause();
      simulation = null;
    }
    sprite = null;
    lastFrame = 0;
    start();
  }

  // Remove the animation and its control, leaving today's still homepage.
  function stop() {
    stopLoop();
    if (simulation) {
      simulation.pause();
      simulation = null;
    }
    context.clearRect(0, 0, width, height);
    context.globalAlpha = 1;
    sprite = null;
    lastFrame = 0;
    syncPauseButton();
    delete layer.dataset.running;
    window.dispatchEvent(new CustomEvent("flock:stopped"));
  }

  function onVisibilityChange() {
    hidden = document.hidden;
    if (!simulation) return;
    simulation.setHidden(hidden);
    syncPauseButton();
    if (hidden) {
      stopLoop();
    } else {
      // Reset the clock so the hidden interval never becomes one huge step.
      lastFrame = 0;
      startLoop();
    }
  }

  function onReducedMotionChange() {
    if (reducedMotion.matches) {
      stop();
    } else {
      start();
    }
  }

  // Older browsers expose addListener instead of addEventListener on media
  // query lists; register the same way everywhere.
  function onMediaChange(query, handler) {
    if (typeof query.addEventListener === "function") {
      query.addEventListener("change", handler);
    } else if (typeof query.addListener === "function") {
      query.addListener(handler);
    }
  }

  if (pauseButton) {
    pauseButton.addEventListener("click", function () {
      if (!simulation) return;
      setPaused(!paused);
      storePause(paused);
    });
  }

  window.addEventListener("resize", function () {
    if (!simulation) return;
    measure();
    draw();
  });

  // The theme toggle changes data-theme but emits no event. The sprite bakes
  // the ink colour, so rebuild it and repaint the held frame at once; no cell
  // is left in the old colour against the new ground.
  if (typeof window.MutationObserver === "function") {
    new window.MutationObserver(function () {
      if (!simulation) return;
      sprite = buildSprite();
      draw();
    }).observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme"],
    });
  }

  document.addEventListener("visibilitychange", onVisibilityChange);
  onMediaChange(reducedMotion, onReducedMotionChange);
  window.addEventListener("flock:restart", restart);

  if (!reducedMotion.matches) start();
})();
