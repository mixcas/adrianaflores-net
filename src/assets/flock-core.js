/* DOM-free simulation core for the homepage flock.
   Positions and velocities live in flat typed arrays so the page script can
   draw them without allocating inside the frame loop. The core never touches
   the DOM or canvas, so Node's test runner can load it directly with a fixed
   seed and reproduce a run exactly. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.FlockCore = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  // Tuning for the walking skeleton. Density, speed and spread will grow with
  // the flock; they stay together here so the feel can be adjusted in one place.
  var DEFAULTS = {
    count: 1,
    margin: 24,
    minSpeed: 14,
    maxSpeed: 30,
  };

  // Mulberry32: a tiny seeded generator, deterministic across runs.
  function createRandom(seed) {
    var state = seed >>> 0;
    return function () {
      state = (state + 0x6d2b79f5) >>> 0;
      var value = state;
      value = Math.imul(value ^ (value >>> 15), value | 1);
      value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
      return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
    };
  }

  function create(options) {
    options = options || {};

    var random = createRandom(options.seed || 0);
    var count = Math.max(1, Math.floor(options.count || DEFAULTS.count));
    var width = Math.max(1, options.width || 1);
    var height = Math.max(1, options.height || 1);
    var margin =
      options.margin != null ? Math.max(0, options.margin) : DEFAULTS.margin;

    var x = new Float64Array(count);
    var y = new Float64Array(count);
    var vx = new Float64Array(count);
    var vy = new Float64Array(count);

    function minX() {
      return Math.min(margin, width / 2);
    }

    function maxX() {
      return Math.max(width - margin, width / 2);
    }

    function minY() {
      return Math.min(margin, height / 2);
    }

    function maxY() {
      return Math.max(height - margin, height / 2);
    }

    function place(index) {
      x[index] = minX() + (maxX() - minX()) * random();
      y[index] = minY() + (maxY() - minY()) * random();

      var angle = random() * Math.PI * 2;
      var speed =
        DEFAULTS.minSpeed +
        (DEFAULTS.maxSpeed - DEFAULTS.minSpeed) * random();
      vx[index] = Math.cos(angle) * speed;
      vy[index] = Math.sin(angle) * speed;
    }

    // Turn a cell back before it leaves the visible world, so the homepage is
    // never left empty.
    function contain(index) {
      if (x[index] < minX()) {
        x[index] = minX();
        vx[index] = Math.abs(vx[index]);
      } else if (x[index] > maxX()) {
        x[index] = maxX();
        vx[index] = -Math.abs(vx[index]);
      }

      if (y[index] < minY()) {
        y[index] = minY();
        vy[index] = Math.abs(vy[index]);
      } else if (y[index] > maxY()) {
        y[index] = maxY();
        vy[index] = -Math.abs(vy[index]);
      }
    }

    for (var index = 0; index < count; index++) place(index);

    function step(dt) {
      // Guard against tab-return jumps and malformed clocks.
      var seconds = dt > 0 && dt < 0.1 ? dt : dt >= 0.1 ? 0.1 : 0;
      for (var i = 0; i < count; i++) {
        x[i] += vx[i] * seconds;
        y[i] += vy[i] * seconds;
        contain(i);
      }
    }

    function resize(nextWidth, nextHeight) {
      width = Math.max(1, nextWidth || 1);
      height = Math.max(1, nextHeight || 1);
      for (var i = 0; i < count; i++) contain(i);
    }

    function eachPosition(callback) {
      for (var i = 0; i < count; i++) callback(x[i], y[i], i);
    }

    return {
      count: count,
      step: step,
      resize: resize,
      eachPosition: eachPosition,
    };
  }

  return { create: create };
});
