/* Page-side wiring for the homepage flock. This file mounts and renders the
   canvas, follows the viewport, and drives the DOM-free simulation core. The
   flock maths lives in flock-core.js so Node can test it without a browser. */
(function () {
  "use strict";

  var layer = document.querySelector(".flock-layer");
  if (!layer) return;

  var canvas = layer.querySelector(".flock-canvas");
  if (!canvas || !window.FlockCore) return;

  // No animation at all for reduced-motion visitors. The stylesheet also hides
  // the layer, so the guarantee holds before any script runs.
  var reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  if (reducedMotion.matches) return;

  var context = canvas.getContext("2d");
  if (!context) return;

  var SPRITE_SIZE = 32; // offscreen soft-edged disc
  var CELL_SIZE = 8; // drawn size in CSS pixels

  var width = 0;
  var height = 0;
  var sprite = null;
  var simulation = null;
  var lastFrame = 0;

  // Read the active theme's ink token. Theme changes are picked up in a later
  // ticket; the walking skeleton only needs the colour it mounted with.
  function inkColour() {
    var value = window
      .getComputedStyle(document.documentElement)
      .getPropertyValue("--color-ink")
      .trim();
    return value || "#111";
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
  }

  function draw() {
    context.clearRect(0, 0, width, height);
    simulation.eachPosition(function (x, y) {
      context.drawImage(
        sprite,
        x - CELL_SIZE / 2,
        y - CELL_SIZE / 2,
        CELL_SIZE,
        CELL_SIZE
      );
    });
  }

  function tick(now) {
    var elapsed = lastFrame ? (now - lastFrame) / 1000 : 0;
    lastFrame = now;
    simulation.step(elapsed);
    draw();
    window.requestAnimationFrame(tick);
  }

  measure();
  sprite = buildSprite();
  simulation = window.FlockCore.create({
    seed: Date.now(),
    width: width,
    height: height,
    count: 1,
  });

  window.addEventListener("resize", measure);
  window.requestAnimationFrame(tick);
})();
