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
  const DEFAULTS = {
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

    // Feathering across the band: the ribbon's core stays fully opaque and
    // the alpha falls off toward its edges, so the band has no hard border.
    edgeFeather: 0.75,

    // Keep-out zones. The page measures rectangles around the name and the
    // visible desktop navigation in CSS pixels. Cells are eased away across
    // the margin and then held strictly outside the rectangle by an epsilon,
    // so no projected cell can come to rest on the letterforms.
    keepOutMargin: 26,
    keepOutSpring: 7,
    keepOutEpsilon: 0.5,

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

  // Themes are a choice between two palette slots, never a palette itself.
  // The page owns the live colours (from --color-ink); tests can inject
  // fixture values and still exercise the mapping.
  function isDarkTheme(theme) {
    return theme === "dark";
  }

  function inkForTheme(theme, palette) {
    if (!palette) return null;
    return isDarkTheme(theme) ? palette.dark : palette.light;
  }

  // Mulberry32: a tiny seeded generator, deterministic across runs.
  function createRandom(seed) {
    let state = seed >>> 0;
    return function () {
      state = (state + 0x6d2b79f5) >>> 0;
      let value = state;
      value = Math.imul(value ^ (value >>> 15), value | 1);
      value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
      return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
    };
  }

  function create(options) {
    options = options || {};

    const random = createRandom(options.seed || 0);
    let count = Math.max(1, Math.floor(options.count || DEFAULTS.countDesktop));
    // The initial count is also the maximum: the density governor only ever
    // lowers it, so every state array is allocated once at this size.
    const capacity = count;
    let width = Math.max(1, options.width || 1);
    let height = Math.max(1, options.height || 1);
    const depth = DEFAULTS.depth;
    const perception2 = DEFAULTS.perception * DEFAULTS.perception;
    const separation2 = DEFAULTS.separation * DEFAULTS.separation;
    const maxSpeed2 = DEFAULTS.maxSpeed * DEFAULTS.maxSpeed;
    const farthestPerspective = DEFAULTS.camera / (DEFAULTS.camera + depth);

    // State. Flat typed arrays: no per-cell objects, no allocation per frame.
    const x = new Float64Array(capacity);
    const y = new Float64Array(capacity);
    const z = new Float64Array(capacity);
    const vx = new Float64Array(capacity);
    const vy = new Float64Array(capacity);
    const vz = new Float64Array(capacity);

    // The cell's fixed place on the band: along it, across it, through it.
    const slot = new Float64Array(capacity);
    const across = new Float64Array(capacity);
    const lane = new Float64Array(capacity);
    const phase = new Float64Array(capacity);

    // Uniform spatial grid over typed arrays. cellCounts doubles as the
    // insertion cursor during a rebuild; cellStarts holds each bucket's offset.
    const cellX = new Int32Array(capacity);
    const cellY = new Int32Array(capacity);
    const cellItems = new Int32Array(capacity);
    let cellCounts = null;
    let cellStarts = null;
    let gridCols = 0;
    let gridRows = 0;

    // Keep-out rectangles in projected viewport pixels, normalised to edges.
    let keepOuts = [];
    let keepOutCount = 0;

    let time = 0;
    let paused = false;
    let hidden = false;
    let governorElapsed = 0;
    let governorSlow = 0;
    let governorSettled = false;
    let anchorX = width * 0.5;
    let anchorY = height * 0.5;
    let headingX = 1;
    let headingY = 0;

    // Scratch objects reused every frame and every projection. Nothing here is
    // allocated inside the loop.
    const projected = { x: 0, y: 0 };
    const force = { x: 0, y: 0, z: 0 };
    const frame = {
      marginX: 0,
      marginY: 0,
      halfLength: 0,
      halfWidth: 0,
      waveAmplitude: 0,
      depthMid: 0,
      depthSpread: 0,
      depthWave: 0,
      centreX: 0,
      centreY: 0,
      keepOutMargin: 0,
      keepOutMargin2: 0,
    };

    function allocateGrid() {
      let nextCols = Math.max(1, Math.ceil(width / DEFAULTS.perception));
      let nextRows = Math.max(1, Math.ceil(height / DEFAULTS.perception));
      let cells = nextCols * nextRows;
      if (nextCols !== gridCols || nextRows !== gridRows || !cellCounts) {
        gridCols = nextCols;
        gridRows = nextRows;
        cellCounts = new Int32Array(cells);
        cellStarts = new Int32Array(cells + 1);
      }
      cellCounts.fill(0);
    }

    function gridColumn(value, extent, columns) {
      let column = Math.floor((value / extent) * columns);
      if (column < 0) return 0;
      if (column >= columns) return columns - 1;
      return column;
    }

    function rebuildGrid() {
      const columns = gridCols;
      const rows = gridRows;

      // The counts double as the insertion cursor, so clear last frame's.
      cellCounts.fill(0);

      for (let i = 0; i < count; i++) {
        cellX[i] = gridColumn(x[i], width, columns);
        cellY[i] = gridColumn(y[i], height, rows);
        cellCounts[cellY[i] * columns + cellX[i]]++;
      }

      let total = 0;
      let cells = columns * rows;
      let c = 0;
      for (c = 0; c < cells; c++) {
        cellStarts[c] = total;
        total += cellCounts[c];
        cellCounts[c] = 0;
      }
      cellStarts[cells] = total;

      for (let index = 0; index < count; index++) {
        let cell = cellY[index] * columns + cellX[index];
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

      let angle = random() * Math.PI * 2;
      let speed = DEFAULTS.cruiseSpeed * (0.5 + 0.7 * random());
      vx[index] = Math.cos(angle) * speed;
      vy[index] = Math.sin(angle) * speed;
      vz[index] = (random() * 2 - 1) * DEFAULTS.depthDrift;
    }

    // Thin the flock without losing the band. This runs at most once per
    // visit, so it compacts in place: no new typed arrays and no grid rebuild.
    function reduceDensity() {
      let nextCount = Math.max(
        1,
        Math.floor(count * DEFAULTS.governorDensity)
      );
      if (nextCount >= count) return;
      let previousCount = count;

      // Sources always sit at or after the destination, so writing forward
      // never overwrites a cell that has not been read yet.
      for (let i = 0; i < nextCount; i++) {
        let source = Math.floor((i * previousCount) / nextCount);
        x[i] = x[source];
        y[i] = y[source];
        z[i] = z[source];
        vx[i] = vx[source];
        vy[i] = vy[source];
        vz[i] = vz[source];
        slot[i] = slot[source];
        across[i] = across[source];
        lane[i] = lane[source];
        phase[i] = phase[source];
      }

      count = nextCount;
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

    // Project a cell's depth into the same perspective eachPosition reports.
    function perspectiveFor(index) {
      let perspective = DEFAULTS.camera / (DEFAULTS.camera + z[index]);
      if (perspective > 1) return 1;
      if (perspective < farthestPerspective) return farthestPerspective;
      return perspective;
    }

    // Fill the shared projected scratch and return the cell's perspective.
    // Used by the keep-out maths and by eachPosition so the projection lives
    // in one place. The scratch object means no allocation per cell.
    function project(index) {
      let perspective = perspectiveFor(index);
      let centreX = width * 0.5;
      let centreY = height * 0.5;
      projected.x = centreX + (x[index] - centreX) * perspective;
      projected.y = centreY + (y[index] - centreY) * perspective;
      return perspective;
    }

    function unproject(index, projectedX, projectedY, perspective) {
      let centreX = width * 0.5;
      let centreY = height * 0.5;
      x[index] = centreX + (projectedX - centreX) / perspective;
      y[index] = centreY + (projectedY - centreY) / perspective;
    }

    // Hard guarantee for keep-out zones: if a projected cell falls inside a
    // rectangle, place it just outside the nearest edge that still lies within
    // the viewport. A zone that cannot be escaped without leaving the viewport
    // (it spans the whole view) is skipped: it cannot be avoided, and pushing
    // cells off-canvas would trade one guarantee for a worse one.
    function escapeKeepOuts(index) {
      if (keepOutCount === 0) return;

      const epsilon = DEFAULTS.keepOutEpsilon;
      let perspective = project(index);
      let projectedX = projected.x;
      let projectedY = projected.y;
      let movedAny = false;

      for (let pass = 0; pass <= keepOutCount; pass++) {
        let moved = false;

        for (let zone = 0; zone < keepOutCount; zone++) {
          let rect = keepOuts[zone];
          if (
            projectedX <= rect.x1 ||
            projectedX >= rect.x2 ||
            projectedY <= rect.y1 ||
            projectedY >= rect.y2
          ) {
            continue;
          }

          let toLeft = projectedX - rect.x1;
          let toRight = rect.x2 - projectedX;
          let toTop = projectedY - rect.y1;
          let toBottom = rect.y2 - projectedY;
          let bestDistance = Infinity;
          let targetX = projectedX;
          let targetY = projectedY;

          // Only an edge whose exit stays inside the viewport is a candidate.
          let candidate = rect.x1 - epsilon;
          if (candidate >= 0 && toLeft < bestDistance) {
            bestDistance = toLeft;
            targetX = candidate;
            targetY = projectedY;
          }
          candidate = rect.x2 + epsilon;
          if (candidate <= width && toRight < bestDistance) {
            bestDistance = toRight;
            targetX = candidate;
            targetY = projectedY;
          }
          candidate = rect.y1 - epsilon;
          if (candidate >= 0 && toTop < bestDistance) {
            bestDistance = toTop;
            targetX = projectedX;
            targetY = candidate;
          }
          candidate = rect.y2 + epsilon;
          if (candidate <= height && toBottom < bestDistance) {
            bestDistance = toBottom;
            targetX = projectedX;
            targetY = candidate;
          }

          if (bestDistance === Infinity) {
            // The rectangle spans the viewport on every side. It cannot be
            // avoided without leaving the canvas, so leave the cell in place.
            continue;
          }

          projectedX = targetX;
          projectedY = targetY;
          moved = true;
          movedAny = true;
        }

        if (!moved) break;
      }

      if (movedAny) unproject(index, projectedX, projectedY, perspective);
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

      escapeKeepOuts(index);
    }

    // Replace the zones with rectangles measured from the live page. Callers
    // pass { x, y, width, height } in CSS pixels. Cells are moved out of the
    // new zones immediately.
    function setKeepOut(rects) {
      keepOuts = [];
      if (rects) {
        for (let i = 0; i < rects.length; i++) {
          let source = rects[i];
          if (!source) continue;
          let left = source.x;
          let top = source.y;
          let rectWidth = source.width;
          let rectHeight = source.height;
          if (
            left == null ||
            top == null ||
            !(rectWidth > 0) ||
            !(rectHeight > 0)
          ) {
            continue;
          }
          keepOuts.push({
            x1: left,
            y1: top,
            x2: left + rectWidth,
            y2: top + rectHeight,
          });
        }
      }
      keepOutCount = keepOuts.length;
      for (let index = 0; index < count; index++) contain(index);
    }

    function updateGuidance(seconds) {
      time += seconds;
      const t = time;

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

      let heading =
        Math.sin(t * 0.09) * 1.15 + Math.cos(t * 0.033 + 0.8) * 0.55;
      headingX = Math.cos(heading);
      headingY = Math.sin(heading);
    }

    function addNeighbourForces(index) {
      const columns = gridCols;
      const rows = gridRows;

      let gridX = cellX[index];
      let gridY = cellY[index];
      let minColumn = gridX > 0 ? gridX - 1 : 0;
      let maxColumn = gridX < columns - 1 ? gridX + 1 : columns - 1;
      let minRow = gridY > 0 ? gridY - 1 : 0;
      let maxRow = gridY < rows - 1 ? gridY + 1 : rows - 1;

      let sepX = 0;
      let sepY = 0;
      let sepZ = 0;
      let aliX = 0;
      let aliY = 0;
      let aliZ = 0;
      let cohX = 0;
      let cohY = 0;
      let cohZ = 0;
      let neighbours = 0;

      columns:
      for (let row = minRow; row <= maxRow; row++) {
        let rowStart = cellStarts[row * columns + minColumn];
        let rowEnd = cellStarts[row * columns + maxColumn + 1];
        for (let item = rowStart; item < rowEnd; item++) {
          let j = cellItems[item];
          if (j === index) continue;

          let dx = x[j] - x[index];
          let dy = y[j] - y[index];
          let dz = z[j] - z[index];
          let distance2 = dx * dx + dy * dy + dz * dz;
          if (distance2 > perception2) continue;

          if (distance2 < separation2) {
            let inverse = 1 / (Math.sqrt(distance2) + 0.001);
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
        let inverseNeighbours = 1 / neighbours;

        force.x += sepX * DEFAULTS.separationWeight;
        force.y += sepY * DEFAULTS.separationWeight;
        force.z += sepZ * DEFAULTS.separationWeight;

        // Align with the neighbours' average velocity, at cruise speed.
        let averageVX = aliX * inverseNeighbours;
        let averageVY = aliY * inverseNeighbours;
        let averageVZ = aliZ * inverseNeighbours;
        let averageSpeed = Math.sqrt(
          averageVX * averageVX + averageVY * averageVY + averageVZ * averageVZ
        );
        if (averageSpeed > 0.0001) {
          let alignScale = DEFAULTS.cruiseSpeed / averageSpeed;
          averageVX *= alignScale;
          averageVY *= alignScale;
          averageVZ *= alignScale;
        }
        force.x += (averageVX - vx[index]) * DEFAULTS.alignmentWeight;
        force.y += (averageVY - vy[index]) * DEFAULTS.alignmentWeight;
        force.z += (averageVZ - vz[index]) * DEFAULTS.alignmentWeight;

        // Cohere toward the neighbours' average position.
        let cohesionX = cohX * inverseNeighbours - x[index];
        let cohesionY = cohY * inverseNeighbours - y[index];
        let cohesionZ = cohZ * inverseNeighbours - z[index];
        let cohesionLength = Math.sqrt(
          cohesionX * cohesionX + cohesionY * cohesionY + cohesionZ * cohesionZ
        );
        if (cohesionLength > 0.0001) {
          let cohesionScale = DEFAULTS.cruiseSpeed / cohesionLength;
          cohesionX *= cohesionScale;
          cohesionY *= cohesionScale;
          cohesionZ *= cohesionScale;
        }
        force.x += (cohesionX - vx[index]) * DEFAULTS.cohesionWeight;
        force.y += (cohesionY - vy[index]) * DEFAULTS.cohesionWeight;
        force.z += (cohesionZ - vz[index]) * DEFAULTS.cohesionWeight;
      }
    }

    function addBandHomeForces(index) {
      // Each cell has a fixed slot along the ribbon and a small offset across
      // it. The slot follows the wandering anchor and turning heading; a slow
      // wave travels along the ribbon so the band folds instead of sliding.
      let along = slot[index] * frame.halfLength;
      let acrossTarget =
        across[index] * frame.halfWidth +
        Math.sin(slot[index] * 5.2 + time * DEFAULTS.bandWaveSpeed + phase[index] * 0.15) *
          frame.waveAmplitude +
        Math.sin(time * 0.9 + phase[index]) * DEFAULTS.shimmer;

      let targetX = anchorX + headingX * along - headingY * acrossTarget;
      let targetY = anchorY + headingY * along + headingX * acrossTarget;

      force.x += (targetX - x[index]) * DEFAULTS.homeSpring;
      force.y += (targetY - y[index]) * DEFAULTS.homeSpring;

      // A gentle shared drift gives the ribbon a sense of travel; the home
      // spring keeps it on its slot.
      force.x +=
        (headingX * DEFAULTS.cruiseSpeed - vx[index]) * DEFAULTS.migrationWeight;
      force.y +=
        (headingY * DEFAULTS.cruiseSpeed - vy[index]) * DEFAULTS.migrationWeight;
    }

    function addDepthForce(index) {
      // Each cell keeps a preferred depth lane, so the band has real
      // thickness and the projection never flattens to one plane.
      let targetZ =
        frame.depthMid +
        lane[index] * frame.depthSpread +
        Math.sin(time * 0.3 + phase[index]) * frame.depthWave;
      force.z += (targetZ - z[index]) * DEFAULTS.depthPull;
    }

    function addKeepOutForces(index) {
      if (keepOutCount === 0) return;

      // Ease cells away from the measured rectangles in projected space,
      // converting the screen-space push back into world units. The hard
      // clamp in contain() is what guarantees the rectangle stays clear.
      let perspective = project(index);
      let projectedX = projected.x;
      let projectedY = projected.y;

      for (let zone = 0; zone < keepOutCount; zone++) {
        let rect = keepOuts[zone];
        let closestX =
          projectedX < rect.x1
            ? rect.x1
            : projectedX > rect.x2
              ? rect.x2
              : projectedX;
        let closestY =
          projectedY < rect.y1
            ? rect.y1
            : projectedY > rect.y2
              ? rect.y2
              : projectedY;
        let offsetX = projectedX - closestX;
        let offsetY = projectedY - closestY;
        let zoneDistance2 = offsetX * offsetX + offsetY * offsetY;

        if (zoneDistance2 === 0) {
          // Inside: push toward the nearest edge.
          let toLeft = projectedX - rect.x1;
          let toRight = rect.x2 - projectedX;
          let toTop = projectedY - rect.y1;
          let toBottom = rect.y2 - projectedY;
          let pushX = -1;
          let pushY = 0;
          let inside = toLeft;
          if (toRight < inside) {
            inside = toRight;
            pushX = 1;
            pushY = 0;
          }
          if (toTop < inside) {
            inside = toTop;
            pushX = 0;
            pushY = -1;
          }
          if (toBottom < inside) {
            inside = toBottom;
            pushX = 0;
            pushY = 1;
          }
          let insideStrength =
            DEFAULTS.keepOutSpring * (frame.keepOutMargin + inside);
          force.x += (pushX * insideStrength) / perspective;
          force.y += (pushY * insideStrength) / perspective;
        } else if (zoneDistance2 < frame.keepOutMargin2) {
          let distance = Math.sqrt(zoneDistance2);
          let falloff =
            DEFAULTS.keepOutSpring * (frame.keepOutMargin - distance);
          force.x += ((offsetX / distance) * falloff) / perspective;
          force.y += ((offsetY / distance) * falloff) / perspective;
        }
      }
    }

    function addContainmentForces(index) {
      if (x[index] < frame.marginX)
        force.x += (frame.marginX - x[index]) * DEFAULTS.boundarySpring;
      else if (x[index] > width - frame.marginX)
        force.x -= (x[index] - (width - frame.marginX)) * DEFAULTS.boundarySpring;

      if (y[index] < frame.marginY)
        force.y += (frame.marginY - y[index]) * DEFAULTS.boundarySpring;
      else if (y[index] > height - frame.marginY)
        force.y -= (y[index] - (height - frame.marginY)) * DEFAULTS.boundarySpring;
    }

    function integrate(index, seconds) {
      let force2 = force.x * force.x + force.y * force.y + force.z * force.z;
      if (force2 > DEFAULTS.maxForce * DEFAULTS.maxForce) {
        let forceScale = DEFAULTS.maxForce / Math.sqrt(force2);
        force.x *= forceScale;
        force.y *= forceScale;
        force.z *= forceScale;
      }

      vx[index] += force.x * seconds;
      vy[index] += force.y * seconds;
      vz[index] += force.z * seconds;

      let speed2 =
        vx[index] * vx[index] +
        vy[index] * vy[index] +
        vz[index] * vz[index];
      if (speed2 > maxSpeed2) {
        let speedScale = DEFAULTS.maxSpeed / Math.sqrt(speed2);
        vx[index] *= speedScale;
        vy[index] *= speedScale;
        vz[index] *= speedScale;
      }

      x[index] += vx[index] * seconds;
      y[index] += vy[index] * seconds;
      z[index] += vz[index] * seconds;
    }

    function advance(seconds, withNeighbours) {
      updateGuidance(seconds);
      if (withNeighbours) rebuildGrid();

      frame.marginX = width * DEFAULTS.boundaryMargin;
      frame.marginY = height * DEFAULTS.boundaryMargin;
      frame.halfLength = Math.min(width, height) * DEFAULTS.bandHalfLength;
      frame.halfWidth = Math.min(width, height) * DEFAULTS.bandWidth;
      frame.waveAmplitude = Math.min(width, height) * DEFAULTS.bandWave;
      frame.depthMid = depth * 0.5;
      frame.depthSpread = depth * DEFAULTS.depthSpread * 0.5;
      frame.depthWave = depth * 0.04;
      frame.centreX = width * 0.5;
      frame.centreY = height * 0.5;
      frame.keepOutMargin = DEFAULTS.keepOutMargin;
      frame.keepOutMargin2 = DEFAULTS.keepOutMargin * DEFAULTS.keepOutMargin;

      for (let i = 0; i < count; i++) {
        force.x = 0;
        force.y = 0;
        force.z = 0;

        if (withNeighbours) addNeighbourForces(i);
        addBandHomeForces(i);
        addDepthForce(i);
        if (keepOutCount > 0) addKeepOutForces(i);
        addContainmentForces(i);
        integrate(i, seconds);
        contain(i);
      }
    }

    function step(dt) {
      // A paused or hidden flock holds its frame: subsequent steps advance
      // nothing until the visitor resumes the motion or returns to the tab.
      if (paused || hidden) return;
      sampleFrame(dt);
      // Guard against tab-return jumps and malformed clocks.
      let seconds = dt > 0 && dt < 0.1 ? dt : dt >= 0.1 ? 0.1 : 0;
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
      let remaining = seconds > 0 ? seconds : 0;
      let steps = 0;
      while (remaining > 0 && steps < DEFAULTS.maxWarmUpSteps) {
        let slice =
          remaining < DEFAULTS.warmUpStep ? remaining : DEFAULTS.warmUpStep;
        advance(slice, false);
        remaining -= slice;
        steps++;
      }
    }

    function resize(nextWidth, nextHeight) {
      width = Math.max(1, nextWidth || 1);
      height = Math.max(1, nextHeight || 1);
      allocateGrid();
      for (let i = 0; i < count; i++) contain(i);
    }

    function eachPosition(callback) {
      const span = 1 - farthestPerspective;

      for (let i = 0; i < count; i++) {
        let perspective = project(i);

        let nearness =
          span > 0.0001 ? (perspective - farthestPerspective) / span : 1;
        let scale = DEFAULTS.sizeMin + (1 - DEFAULTS.sizeMin) * nearness;
        // Fold the distance across the ribbon into the opacity: core cells
        // stay dark and the edges fade out, without any texture asset.
        let feather = 1 - DEFAULTS.edgeFeather * Math.abs(across[i]);
        let alpha =
          (DEFAULTS.alphaMin + (1 - DEFAULTS.alphaMin) * nearness) * feather;

        // Five positional arguments are deliberate: a record per cell would
        // allocate inside the frame loop, which the spec forbids.
        callback(projected.x, projected.y, i, scale, alpha);
      }
    }

    allocateGrid();
    for (let index = 0; index < count; index++) place(index);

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
      setKeepOut: setKeepOut,
      eachPosition: eachPosition,
    };
  }

  return {
    create: create,
    defaults: DEFAULTS,
    isDarkTheme: isDarkTheme,
    inkForTheme: inkForTheme,
  };
});
