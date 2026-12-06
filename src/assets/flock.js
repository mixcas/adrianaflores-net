/* Page-side wiring for the homepage flock. This file mounts and renders the
   canvas, follows the viewport, and drives the DOM-free simulation core. The
   flock maths lives in flock-core.js so Node can test it without a browser. */
(function () {
  "use strict";

  var layer = document.querySelector(".flock-layer");
  if (!layer) return;

  var canvas = layer.querySelector(".flock-canvas");
  if (!canvas || !window.FlockCore) return;

  // The sidebar is off-canvas on mobile, so only the name is a keep-out zone
  // there. On desktop the top-bar link and the sidebar's labels and links are
  // measured from the live layout.
  var desktopLayout = window.matchMedia("(min-width: 769px)");
  var NAV_SELECTOR =
    ".top-link, .sidebar-label, .sidebar-link, .sidebar-link-category, .sidebar-lang-switcher a";

  var context = canvas.getContext("2d");
  if (!context) return;

  // No animation at all for reduced-motion visitors. The stylesheet also hides
  // the layer, so the guarantee holds before any script runs. The preference
  // is watched live in both directions.
  var reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

  var settings = window.FlockCore.defaults;
  var SPRITE_SIZE = 32; // offscreen soft-edged disc
  var CELL_SIZE = settings.cellSize;

  var width = 0;
  var height = 0;
  var sprite = null;
  var simulation = null;
  var lastFrame = 0;
  var frameRequest = 0;
  var paused = false;
  var hidden = document.hidden;
  var pauseButton = document.querySelector(".flock-pause");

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

  function currentTheme() {
    return document.documentElement.getAttribute("data-theme") === "dark"
      ? "dark"
      : "light";
  }

  // Read the active theme's live ink token. The core's pure mapping is only
  // the fallback, so the stylesheet's tokens remain the runtime source of truth.
  function inkColour() {
    var value = window
      .getComputedStyle(document.documentElement)
      .getPropertyValue("--color-ink")
      .trim();
    return value || window.FlockCore.inkForTheme(currentTheme());
  }

  function withAlpha(colour, alpha) {
    var hex = colour.replace(/^#/, "");
    if (hex.length === 3) {
      hex = hex[0] + hex[0] + hex[1] + hex[1] + hex[2] + hex[2];
    }
    if (/^[0-9a-f]{6}$/i.test(hex)) {
      var red = parseInt(hex.slice(0, 2), 16);
      var green = parseInt(hex.slice(2, 4), 16);
      var blue = parseInt(hex.slice(4, 6), 16);
      return "rgba(" + red + "," + green + "," + blue + "," + alpha + ")";
    }
    return colour;
  }

  function buildSprite() {
    var offscreen = document.createElement("canvas");
    offscreen.width = SPRITE_SIZE;
    offscreen.height = SPRITE_SIZE;
    var spriteContext = offscreen.getContext("2d");
    var centre = SPRITE_SIZE / 2;
    var ink = inkColour();
    var gradient = spriteContext.createRadialGradient(
      centre,
      centre,
      0,
      centre,
      centre,
      centre
    );
    gradient.addColorStop(0, withAlpha(ink, 1));
    gradient.addColorStop(0.35, withAlpha(ink, 0.7));
    gradient.addColorStop(1, withAlpha(ink, 0));
    spriteContext.fillStyle = gradient;
    spriteContext.fillRect(0, 0, SPRITE_SIZE, SPRITE_SIZE);
    return offscreen;
  }

  function measure() {
    // Cap the backing store at 2 device pixels per CSS pixel.
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = Math.max(1, Math.round(width * dpr));
    canvas.height = Math.max(1, Math.round(height * dpr));
    context.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (simulation) simulation.resize(width, height);
    measureKeepOut();
  }

  // A keep-out rectangle in CSS pixels, or null when the element has no box
  // or sits entirely outside the viewport (such as a scrolled-away sidebar
  // entry or a desktop-hidden mobile item).
  function visibleRect(element) {
    var rect = element.getBoundingClientRect();
    if (!(rect.width > 0) || !(rect.height > 0)) return null;
    var viewportWidth = window.innerWidth || width;
    var viewportHeight = window.innerHeight || height;
    if (rect.bottom <= 0 || rect.right <= 0) return null;
    if (rect.top >= viewportHeight || rect.left >= viewportWidth) return null;
    return {
      x: rect.left,
      y: rect.top,
      width: rect.width,
      height: rect.height,
    };
  }

  // The name is always measured. The navigation is measured only on the
  // desktop layout, and only for anchors that are actually visible.
  function measureKeepOut() {
    if (!simulation) return;
    var rects = [];

    var title = document.querySelector(".site-title");
    if (title) {
      var titleRect = visibleRect(title);
      if (titleRect) rects.push(titleRect);
    }

    if (desktopLayout.matches) {
      var links = document.querySelectorAll(NAV_SELECTOR);
      for (var index = 0; index < links.length; index++) {
        var linkRect = visibleRect(links[index]);
        if (linkRect) rects.push(linkRect);
      }
    }

    simulation.setKeepOut(rects);
  }

  // Defined once so the frame loop passes the same function every frame and
  // allocates nothing while drawing.
  function drawCell(x, y, index, scale, alpha) {
    var size = CELL_SIZE * scale;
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
    var elapsed = lastFrame ? (now - lastFrame) / 1000 : 0;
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

  // The band is formed synchronously before the first paint. Restart the
  // stylesheet's fade afterwards, so the visitor never sees the cells gather.
  function restartFade() {
    if (typeof layer.getAnimations !== "function") return;
    var animations = layer.getAnimations();
    for (var i = 0; i < animations.length; i++) {
      animations[i].currentTime = 0;
    }
  }

  // Build the animation from nothing. Used on load and whenever reduced motion
  // is turned back off while the page is open.
  function start() {
    if (simulation || reducedMotion.matches) return;

    measure();
    sprite = buildSprite();

    var smallScreen = window.matchMedia("(max-width: 768px)").matches;
    simulation = window.FlockCore.create({
      seed: Date.now(),
      width: width,
      height: height,
      count: smallScreen ? settings.countSmall : settings.countDesktop,
    });
    measureKeepOut();
    simulation.warmUp(settings.warmUpSeconds);

    hidden = document.hidden;
    simulation.setHidden(hidden);

    // Draw the held frame before revealing anything, so a remembered pause
    // opens on a formed flock rather than an empty layer.
    paused = storedPause();
    if (paused) simulation.pause();
    draw();

    restartFade();

    // The control is revealed only once the animation can actually run. Its
    // saved choice is honoured again after a rebuild.
    if (pauseButton) {
      pauseButton.setAttribute("aria-pressed", String(paused));
      pauseButton.hidden = false;
    }

    lastFrame = 0;
    if (!hidden) frameRequest = window.requestAnimationFrame(tick);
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
    if (pauseButton) pauseButton.hidden = true;
  }

  function onVisibilityChange() {
    hidden = document.hidden;
    if (!simulation) return;
    simulation.setHidden(hidden);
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

  // The zones depend on where the text actually lands, so re-measure after
  // the webfonts settle and whenever the viewport or layout breakpoint moves.
  if (document.fonts) {
    if (document.fonts.ready && typeof document.fonts.ready.then === "function") {
      document.fonts.ready.then(measureKeepOut);
    }
    if (typeof document.fonts.addEventListener === "function") {
      document.fonts.addEventListener("loadingdone", measureKeepOut);
    }
  }
  if (typeof desktopLayout.addEventListener === "function") {
    desktopLayout.addEventListener("change", measureKeepOut);
  } else if (typeof desktopLayout.addListener === "function") {
    desktopLayout.addListener(measureKeepOut);
  }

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
  reducedMotion.addEventListener("change", onReducedMotionChange);

  if (!reducedMotion.matches) start();
})();
