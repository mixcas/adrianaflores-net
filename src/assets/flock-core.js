/* DOM-free simulation core for the homepage flock.
   Positions and velocities live in flat typed arrays so the page script can
   draw them without allocating inside the frame loop. The core never touches
   the DOM or canvas, so Node's test runner can load it directly with a fixed
   seed and reproduce a run exactly.

   The flock is simulated in three dimensions. Separation, alignment and
   cohesion give the cells their local jostle; a moving band home keeps them
   gathered into one long, folding ribbon that wheels across the page, and a
   soft boundary turns the ribbon back before it leaves the viewport. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.FlockCore = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  // All tuning for the feel lives here. The page script reads the density,
  // size and warm-up values from this block so the flock can be adjusted in
  // one place without touching the simulation or the renderer.
  var DEFAULTS = {
    // Density: about ten thousand cells on desktop, fewer on small screens.
    countDesktop: 10000,
    countSmall: 3000,

    // Rendering size of the nearest cell, in CSS pixels.
    cellSize: 2.6,

    // Local flocking, in world pixels and seconds.
    perception: 32,
    separation: 9,
    maxSpeed: 62,
    cruiseSpeed: 34,
    maxForce: 130,
    maxNeighbours: 8,
    separationWeight: 1.4,
    alignmentWeight: 0.8,
    cohesionWeight: 0.25,

    // The band home: one long ribbon that follows a slowly wandering anchor
    // and a slowly turning heading. Fractions are of the shorter viewport side.
    bandHalfLength: 0.26,
    bandWidth: 0.075,
    bandWave: 0.015,
    bandWaveSpeed: 0.32,
    shimmer: 2.5,
    homeSpring: 1.2,
    migrationWeight: 0.2,

    // Soft containment volume, as a fraction of each viewport axis.
    boundaryMargin: 0.06,
    boundarySpring: 2,

    // Depth volume and perspective. z runs from 0 (nearest) to depth.
    depth: 620,
    camera: 1250,
    depthSpread: 0.6,
    depthPull: 0.5,
    depthDrift: 8,

    // Size and opacity falloff for far cells.
    sizeMin: 0.5,
    alphaMin: 0.14,

    // The band is formed before the first paint, then the CSS fade starts.
    warmUpSeconds: 3,
    warmUpStep: 1 / 30,
    maxWarmUpSteps: 90,

    // Density governor: watch the opening seconds of movement. If the frames
    // are slow, thin the flock once and keep it thinner for the visit.
    governorWindow: 3,
    governorSlowFrame: 1 / 30,
    governorSlowShare: 0.5,
    governorMaxFrame: 0.5,
    governorDensity: 0.6,
  };

  // Colour is not tuning: these are the two --color-ink token values from the
  // stylesheet. The page reads the live token first and uses this mapping only
  // as its normal fallback, so the stylesheet stays the runtime source of truth.
  var INK_BY_THEME = { light: "#111", dark: "#e8e6e1" };

  function inkForTheme(theme) {
    return theme === "dark" ? INK_BY_THEME.dark : INK_BY_THEME.light;
  }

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
    var count = Math.max(1, Math.floor(options.count || DEFAULTS.countDesktop));
    var width = Math.max(1, options.width || 1);
    var height = Math.max(1, options.height || 1);
    var depth =
      options.depth != null ? Math.max(1, options.depth) : DEFAULTS.depth;
    var perception2 = DEFAULTS.perception * DEFAULTS.perception;
    var separation2 = DEFAULTS.separation * DEFAULTS.separation;
    var maxSpeed2 = DEFAULTS.maxSpeed * DEFAULTS.maxSpeed;

    // State. Flat typed arrays: no per-cell objects, no allocation per frame.
    var x = new Float64Array(count);
    var y = new Float64Array(count);
    var z = new Float64Array(count);
    var vx = new Float64Array(count);
    var vy = new Float64Array(count);
    var vz = new Float64Array(count);

    // The cell's fixed place on the band: along it, across it, through it.
    var slot = new Float64Array(count);
    var across = new Float64Array(count);
    var lane = new Float64Array(count);
    var phase = new Float64Array(count);

    // Uniform spatial grid over typed arrays. cellCounts doubles as the
    // insertion cursor during a rebuild; cellStarts holds each bucket's offset.
    var cellX = new Int32Array(count);
    var cellY = new Int32Array(count);
    var cellItems = new Int32Array(count);
    var cellCounts = null;
    var cellStarts = null;
    var gridCols = 0;
    var gridRows = 0;

    var time = 0;
    var paused = false;
    var hidden = false;
    var governorElapsed = 0;
    var governorSlow = 0;
    var governorSettled = false;
    var anchorX = width * 0.5;
    var anchorY = height * 0.5;
    var headingX = 1;
    var headingY = 0;

    function allocateGrid() {
      var nextCols = Math.max(1, Math.ceil(width / DEFAULTS.perception));
      var nextRows = Math.max(1, Math.ceil(height / DEFAULTS.perception));
      var cells = nextCols * nextRows;
      if (nextCols !== gridCols || nextRows !== gridRows || !cellCounts) {
        gridCols = nextCols;
        gridRows = nextRows;
        cellCounts = new Int32Array(cells);
        cellStarts = new Int32Array(cells + 1);
      }
      cellCounts.fill(0);
    }

    function gridColumn(value, extent, columns) {
      var column = Math.floor((value / extent) * columns);
      if (column < 0) return 0;
      if (column >= columns) return columns - 1;
      return column;
    }

    function rebuildGrid() {
      var columns = gridCols;
      var rows = gridRows;

      // The counts double as the insertion cursor, so clear last frame's.
      cellCounts.fill(0);

      for (var i = 0; i < count; i++) {
        cellX[i] = gridColumn(x[i], width, columns);
        cellY[i] = gridColumn(y[i], height, rows);
        cellCounts[cellY[i] * columns + cellX[i]]++;
      }

      var total = 0;
      var cells = columns * rows;
      for (var c = 0; c < cells; c++) {
        cellStarts[c] = total;
        total += cellCounts[c];
        cellCounts[c] = 0;
      }
      cellStarts[cells] = total;

      for (var index = 0; index < count; index++) {
        var cell = cellY[index] * columns + cellX[index];
        cellItems[cellStarts[cell] + cellCounts[cell]] = index;
        cellCounts[cell]++;
      }
    }

    function place(index) {
      // A cold start: cells scattered across the middle of the page and
      // through the depth. The warm-up gathers them onto their places in the
      // band before the first paint.
      x[index] = width * (0.25 + 0.5 * random());
      y[index] = height * (0.25 + 0.5 * random());
      z[index] = depth * (0.16 + 0.68 * random());

      // Evenly seeded slots with a little jitter keep the ribbon full without
      // letting the cells form a comb.
      slot[index] = ((index + random()) / count) * 2 - 1;
      across[index] = random() * 2 - 1;
      lane[index] = random() * 2 - 1;
      phase[index] = random() * Math.PI * 2;

      var angle = random() * Math.PI * 2;
      var speed = DEFAULTS.cruiseSpeed * (0.5 + 0.7 * random());
      vx[index] = Math.cos(angle) * speed;
      vy[index] = Math.sin(angle) * speed;
      vz[index] = (random() * 2 - 1) * DEFAULTS.depthDrift;
    }

    // Thin the flock without losing the band. This runs at most once per
    // visit, so the new arrays are not an allocation inside the frame loop.
    function reduceDensity() {
      var nextCount = Math.max(
        1,
        Math.floor(count * DEFAULTS.governorDensity)
      );
      if (nextCount >= count) return;
      var previousCount = count;

      function resample(source) {
        var target = new Float64Array(nextCount);
        for (var i = 0; i < nextCount; i++) {
          target[i] = source[Math.floor((i * previousCount) / nextCount)];
        }
        return target;
      }

      x = resample(x);
      y = resample(y);
      z = resample(z);
      vx = resample(vx);
      vy = resample(vy);
      vz = resample(vz);
      slot = resample(slot);
      across = resample(across);
      lane = resample(lane);
      phase = resample(phase);

      count = nextCount;
      cellX = new Int32Array(count);
      cellY = new Int32Array(count);
      cellItems = new Int32Array(count);
      gridCols = 0;
      gridRows = 0;
      allocateGrid();
    }

    // Watch only the opening seconds. A tab-return clock is not a frame
    // sample, so a huge gap never counts as evidence of a slow device.
    function sampleFrame(seconds) {
      if (governorSettled) return;
      if (!(seconds > 0) || seconds > DEFAULTS.governorMaxFrame) return;

      governorElapsed += seconds;
      if (seconds > DEFAULTS.governorSlowFrame) governorSlow += seconds;
      if (governorElapsed < DEFAULTS.governorWindow) return;

      governorSettled = true;
      if (governorSlow >= governorElapsed * DEFAULTS.governorSlowShare) {
        reduceDensity();
      }
    }

    // Turn a cell back before it leaves the visible world. The soft boundary
    // force in the step does the steering; this hard clamp is the guarantee.
    function contain(index) {
      if (x[index] < 0) {
        x[index] = 0;
        if (vx[index] < 0) vx[index] = -vx[index] * 0.6;
      } else if (x[index] > width) {
        x[index] = width;
        if (vx[index] > 0) vx[index] = -vx[index] * 0.6;
      }

      if (y[index] < 0) {
        y[index] = 0;
        if (vy[index] < 0) vy[index] = -vy[index] * 0.6;
      } else if (y[index] > height) {
        y[index] = height;
        if (vy[index] > 0) vy[index] = -vy[index] * 0.6;
      }

      if (z[index] < 0) {
        z[index] = 0;
        if (vz[index] < 0) vz[index] = -vz[index] * 0.6;
      } else if (z[index] > depth) {
        z[index] = depth;
        if (vz[index] > 0) vz[index] = -vz[index] * 0.6;
      }
    }

    function updateGuidance(seconds) {
      time += seconds;
      var t = time;

      // The anchor drifts in a slow figure-eight, crossing the middle of the
      // page without resting. The heading turns slower still, so the band
      // wheels and folds rather than sliding in one direction.
      anchorX =
        width * 0.5 +
        Math.sin(t * 0.11) * width * 0.09 +
        Math.sin(t * 0.047 + 1.7) * width * 0.025;
      anchorY =
        height * 0.5 +
        Math.cos(t * 0.09 + 0.6) * height * 0.09 +
        Math.sin(t * 0.041) * height * 0.025;

      var heading =
        Math.sin(t * 0.09) * 1.15 + Math.cos(t * 0.033 + 0.8) * 0.55;
      headingX = Math.cos(heading);
      headingY = Math.sin(heading);
    }

    function advance(seconds, withNeighbours) {
      updateGuidance(seconds);
      if (withNeighbours) rebuildGrid();

      var columns = gridCols;
      var rows = gridRows;
      var marginX = width * DEFAULTS.boundaryMargin;
      var marginY = height * DEFAULTS.boundaryMargin;
      var halfLength = Math.min(width, height) * DEFAULTS.bandHalfLength;
      var halfWidth = Math.min(width, height) * DEFAULTS.bandWidth;
      var waveAmplitude = Math.min(width, height) * DEFAULTS.bandWave;
      var waveSpeed = DEFAULTS.bandWaveSpeed;
      var shimmer = DEFAULTS.shimmer;
      var homeSpring = DEFAULTS.homeSpring;
      var maxForce = DEFAULTS.maxForce;
      var depthMid = depth * 0.5;
      var depthSpread = depth * DEFAULTS.depthSpread * 0.5;
      var depthWave = depth * 0.04;

      for (var i = 0; i < count; i++) {
        var fx = 0;
        var fy = 0;
        var fz = 0;

        if (withNeighbours) {
          // --- Neighbourhood -------------------------------------------------
          var gridX = cellX[i];
          var gridY = cellY[i];
          var minColumn = gridX > 0 ? gridX - 1 : 0;
          var maxColumn = gridX < columns - 1 ? gridX + 1 : columns - 1;
          var minRow = gridY > 0 ? gridY - 1 : 0;
          var maxRow = gridY < rows - 1 ? gridY + 1 : rows - 1;

          var sepX = 0;
          var sepY = 0;
          var sepZ = 0;
          var aliX = 0;
          var aliY = 0;
          var aliZ = 0;
          var cohX = 0;
          var cohY = 0;
          var cohZ = 0;
          var neighbours = 0;

          columns:
          for (var row = minRow; row <= maxRow; row++) {
            var rowStart = cellStarts[row * columns + minColumn];
            var rowEnd = cellStarts[row * columns + maxColumn + 1];
            for (var item = rowStart; item < rowEnd; item++) {
              var j = cellItems[item];
              if (j === i) continue;

              var dx = x[j] - x[i];
              var dy = y[j] - y[i];
              var dz = z[j] - z[i];
              var distance2 = dx * dx + dy * dy + dz * dz;
              if (distance2 > perception2) continue;

              if (distance2 < separation2) {
                var inverse = 1 / (Math.sqrt(distance2) + 0.001);
                sepX -= dx * inverse;
                sepY -= dy * inverse;
                sepZ -= dz * inverse;
              }

              aliX += vx[j];
              aliY += vy[j];
              aliZ += vz[j];
              cohX += x[j];
              cohY += y[j];
              cohZ += z[j];
              neighbours++;

              if (neighbours >= DEFAULTS.maxNeighbours) break columns;
            }
          }

          if (neighbours > 0) {
            var inverseNeighbours = 1 / neighbours;

            fx += sepX * DEFAULTS.separationWeight;
            fy += sepY * DEFAULTS.separationWeight;
            fz += sepZ * DEFAULTS.separationWeight;

            // Align with the neighbours' average velocity, at cruise speed.
            var averageVX = aliX * inverseNeighbours;
            var averageVY = aliY * inverseNeighbours;
            var averageVZ = aliZ * inverseNeighbours;
            var averageSpeed = Math.sqrt(
              averageVX * averageVX + averageVY * averageVY + averageVZ * averageVZ
            );
            if (averageSpeed > 0.0001) {
              var alignScale = DEFAULTS.cruiseSpeed / averageSpeed;
              averageVX *= alignScale;
              averageVY *= alignScale;
              averageVZ *= alignScale;
            }
            fx += (averageVX - vx[i]) * DEFAULTS.alignmentWeight;
            fy += (averageVY - vy[i]) * DEFAULTS.alignmentWeight;
            fz += (averageVZ - vz[i]) * DEFAULTS.alignmentWeight;

            // Cohere toward the neighbours' average position.
            var cohesionX = cohX * inverseNeighbours - x[i];
            var cohesionY = cohY * inverseNeighbours - y[i];
            var cohesionZ = cohZ * inverseNeighbours - z[i];
            var cohesionLength = Math.sqrt(
              cohesionX * cohesionX +
                cohesionY * cohesionY +
                cohesionZ * cohesionZ
            );
            if (cohesionLength > 0.0001) {
              var cohesionScale = DEFAULTS.cruiseSpeed / cohesionLength;
              cohesionX *= cohesionScale;
              cohesionY *= cohesionScale;
              cohesionZ *= cohesionScale;
            }
            fx += (cohesionX - vx[i]) * DEFAULTS.cohesionWeight;
            fy += (cohesionY - vy[i]) * DEFAULTS.cohesionWeight;
            fz += (cohesionZ - vz[i]) * DEFAULTS.cohesionWeight;
          }
        }

        // --- Band home -----------------------------------------------------
        // Each cell has a fixed slot along the ribbon and a small offset across
        // it. The slot follows the wandering anchor and turning heading; a slow
        // wave travels along the ribbon so the band folds instead of sliding.
        var along = slot[i] * halfLength;
        var acrossTarget =
          across[i] * halfWidth +
          Math.sin(slot[i] * 5.2 + time * waveSpeed + phase[i] * 0.15) *
            waveAmplitude +
          Math.sin(time * 0.9 + phase[i]) * shimmer;

        var targetX = anchorX + headingX * along - headingY * acrossTarget;
        var targetY = anchorY + headingY * along + headingX * acrossTarget;

        fx += (targetX - x[i]) * homeSpring;
        fy += (targetY - y[i]) * homeSpring;

        // A gentle shared drift gives the ribbon a sense of travel; the home
        // spring keeps it on its slot.
        fx += (headingX * DEFAULTS.cruiseSpeed - vx[i]) * DEFAULTS.migrationWeight;
        fy += (headingY * DEFAULTS.cruiseSpeed - vy[i]) * DEFAULTS.migrationWeight;

        // --- Depth ---------------------------------------------------------
        // Each cell keeps a preferred depth lane, so the band has real
        // thickness and the projection never flattens to one plane.
        var targetZ =
          depthMid +
          lane[i] * depthSpread +
          Math.sin(time * 0.3 + phase[i]) * depthWave;
        fz += (targetZ - z[i]) * DEFAULTS.depthPull;

        // --- Soft containment ---------------------------------------------
        if (x[i] < marginX) fx += (marginX - x[i]) * DEFAULTS.boundarySpring;
        else if (x[i] > width - marginX)
          fx -= (x[i] - (width - marginX)) * DEFAULTS.boundarySpring;

        if (y[i] < marginY) fy += (marginY - y[i]) * DEFAULTS.boundarySpring;
        else if (y[i] > height - marginY)
          fy -= (y[i] - (height - marginY)) * DEFAULTS.boundarySpring;

        // --- Integrate -----------------------------------------------------
        var force2 = fx * fx + fy * fy + fz * fz;
        if (force2 > maxForce * maxForce) {
          var forceScale = maxForce / Math.sqrt(force2);
          fx *= forceScale;
          fy *= forceScale;
          fz *= forceScale;
        }

        vx[i] += fx * seconds;
        vy[i] += fy * seconds;
        vz[i] += fz * seconds;

        var speed2 = vx[i] * vx[i] + vy[i] * vy[i] + vz[i] * vz[i];
        if (speed2 > maxSpeed2) {
          var speedScale = DEFAULTS.maxSpeed / Math.sqrt(speed2);
          vx[i] *= speedScale;
          vy[i] *= speedScale;
          vz[i] *= speedScale;
        }

        x[i] += vx[i] * seconds;
        y[i] += vy[i] * seconds;
        z[i] += vz[i] * seconds;
        contain(i);
      }
    }

    function step(dt) {
      // A paused or hidden flock holds its frame: subsequent steps advance
      // nothing until the visitor resumes the motion or returns to the tab.
      if (paused || hidden) return;
      sampleFrame(dt);
      // Guard against tab-return jumps and malformed clocks.
      var seconds = dt > 0 && dt < 0.1 ? dt : dt >= 0.1 ? 0.1 : 0;
      if (seconds > 0) advance(seconds, true);
    }

    function pause() {
      paused = true;
    }

    function resume() {
      paused = false;
    }

    function setHidden(value) {
      hidden = !!value;
    }

    function warmUp(seconds) {
      // Form the band synchronously before the first paint. The band home
      // alone can gather the cells, so the warm-up skips the neighbour grid
      // and stays cheap even at full density. The number of steps is bounded
      // so a large density cannot stall the page for long.
      var remaining = seconds > 0 ? seconds : 0;
      var steps = 0;
      while (remaining > 0 && steps < DEFAULTS.maxWarmUpSteps) {
        var slice =
          remaining < DEFAULTS.warmUpStep ? remaining : DEFAULTS.warmUpStep;
        advance(slice, false);
        remaining -= slice;
        steps++;
      }
      return steps;
    }

    function resize(nextWidth, nextHeight) {
      width = Math.max(1, nextWidth || 1);
      height = Math.max(1, nextHeight || 1);
      allocateGrid();
      for (var i = 0; i < count; i++) contain(i);
    }

    function eachPosition(callback) {
      var centreX = width * 0.5;
      var centreY = height * 0.5;
      var farthest = DEFAULTS.camera / (DEFAULTS.camera + depth);
      var span = 1 - farthest;

      for (var i = 0; i < count; i++) {
        var perspective = DEFAULTS.camera / (DEFAULTS.camera + z[i]);
        if (perspective > 1) perspective = 1;
        else if (perspective < farthest) perspective = farthest;

        var nearness = span > 0.0001 ? (perspective - farthest) / span : 1;
        var scale = DEFAULTS.sizeMin + (1 - DEFAULTS.sizeMin) * nearness;
        var alpha = DEFAULTS.alphaMin + (1 - DEFAULTS.alphaMin) * nearness;

        callback(
          centreX + (x[i] - centreX) * perspective,
          centreY + (y[i] - centreY) * perspective,
          i,
          scale,
          alpha
        );
      }
    }

    allocateGrid();
    for (var index = 0; index < count; index++) place(index);

    return {
      get count() {
        return count;
      },
      step: step,
      warmUp: warmUp,
      pause: pause,
      resume: resume,
      setHidden: setHidden,
      resize: resize,
      eachPosition: eachPosition,
    };
  }

  return { create: create, defaults: DEFAULTS, inkForTheme: inkForTheme };
});
