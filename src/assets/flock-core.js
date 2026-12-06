/* DOM-free simulation core for the homepage flock.
   Positions and velocities live in flat typed arrays so the page script can
   draw them without allocating inside the frame loop. The core never touches
   the DOM or canvas, so Node's test runner can load it directly with a fixed
   seed and reproduce a run exactly.

   The flock is simulated in three dimensions. Separation, alignment and
   cohesion give the cells their local jostle; a softly bounded, drifting cloud
   keeps them gathered as one loose murmuration, and a soft viewport boundary
   turns them back before they leave the page. */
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
    // Density: a dense desktop flock, fewer cells on small screens.
    countDesktop: 13500,
    countSmall: 3000,

    // Rendering size of the nearest cell, in CSS pixels.
    cellSize: 2.2,

    // Local flocking, in world pixels and seconds.
    perception: 25,
    separation: 27,
    maxSpeed: 28,
    cruiseSpeed: 0,
    maxForce: 355,
    maxNeighbours: 24,
    separationWeight: 2.65,
    alignmentWeight: 0.05,
    cohesionWeight: 1.05,

    // The flock home: a loose cloud around a slowly wandering anchor. The
    // radius and depth are fractions; cells are only pushed back when they
    // leave the cloud, so they stay free to churn inside it.
    cloudRadius: 0.43,
    cloudDepth: 0.23,
    // Small screens get proportionally more room, so the cloud reads at the
    // same visual scale on a narrow viewport.
    mobileCloudScale: 2,
    cloudSpring: 1.95,
    cloudSwirl: 0.13,
    anchorWanderX: 0.33,
    anchorWanderY: 0.175,
    migrationWeight: 0.84,

    // Turbulence: a slow, spatial curl that keeps the cloud churning. Raise
    // the amplitude or lower scale for a wilder flock.
    turbulence: 21.5,
    turbulenceScale: 0.042,
    turbulenceSpeed: 1.57,

    // Soft containment volume, as a fraction of each viewport axis.
    boundaryMargin: 0.005,
    boundarySpring: 1.3,

    // Depth volume and perspective. z runs from 0 (nearest) to depth.
    depth: 620,
    camera: 3000,
    depthDrift: 12,

    // Size and opacity falloff for far cells.
    sizeMin: 1,
    alphaMin: 0.09,

    // Feathering across the cloud: the core stays fully opaque and the alpha
    // falls off toward the edges, so the flock has no hard border.
    edgeFeather: 0.23,

    // The cloud is formed before the first paint, then the CSS fade starts.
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
    const cloudScale = options.smallScreen ? DEFAULTS.mobileCloudScale : 1;
    const perception2 = DEFAULTS.perception * DEFAULTS.perception;
    const farthestPerspective = DEFAULTS.camera / (DEFAULTS.camera + depth);

    // State. Flat typed arrays: no per-cell objects, no allocation per frame.
    const x = new Float64Array(capacity);
    const y = new Float64Array(capacity);
    const z = new Float64Array(capacity);
    const vx = new Float64Array(capacity);
    const vy = new Float64Array(capacity);
    const vz = new Float64Array(capacity);

    // A per-cell phase keeps the turbulence from moving every cell in lockstep.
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

    // Start each run at a different point along the wandering anchor path,
    // so even the first visible cloud forms in a fresh place and orientation.
    let time = random() * 240;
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
      cloudRadius: 0,
      cloudDepth: 0,
      depthMid: 0,
      centreX: 0,
      centreY: 0,
      centroidX: 0,
      centroidY: 0,
      separation2: 0,
      maxSpeed2: 0,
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
      // A cold start inside an ellipsoid, not a box: a uniform point in a
      // sphere, scaled into the cloud's volume around the current anchor.
      // The warm-up gathers any stragglers before the first paint.
      let vertical = random() * 2 - 1;
      let around = random() * Math.PI * 2;
      let radius = Math.cbrt(random());
      let horizontal = Math.sqrt(Math.max(0, 1 - vertical * vertical));
      let spread = Math.min(width, height) * 0.32 * cloudScale;

      x[index] = anchorX + Math.cos(around) * horizontal * radius * spread;
      y[index] = anchorY + Math.sin(around) * horizontal * radius * spread;
      z[index] = depth * 0.5 + vertical * radius * depth * 0.34 * cloudScale;

      phase[index] = random() * Math.PI * 2;

      let angle = random() * Math.PI * 2;
      let speed = DEFAULTS.cruiseSpeed * (0.5 + 0.7 * random());
      vx[index] = Math.cos(angle) * speed;
      vy[index] = Math.sin(angle) * speed;
      vz[index] = (random() * 2 - 1) * DEFAULTS.depthDrift;
    }

    // Thin the flock without losing the cloud. This runs at most once per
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

    // Fill the shared projected scratch for eachPosition, so the projection
    // lives in one place. The scratch object means no allocation per cell.
    function project(index) {
      let perspective = perspectiveFor(index);
      let centreX = width * 0.5;
      let centreY = height * 0.5;
      projected.x = centreX + (x[index] - centreX) * perspective;
      projected.y = centreY + (y[index] - centreY) * perspective;
      return perspective;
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
      const t = time;

      // The anchor drifts in a slow figure-eight, carrying the cloud across
      // the page without resting. The heading turns slower still, giving the
      // whole murmuration a shared direction of travel.
      let wanderX = width * DEFAULTS.anchorWanderX;
      let wanderY = height * DEFAULTS.anchorWanderY;
      anchorX =
        width * 0.5 +
        Math.sin(t * 0.11) * wanderX +
        Math.sin(t * 0.047 + 1.7) * wanderX * 0.28;
      anchorY =
        height * 0.5 +
        Math.cos(t * 0.09 + 0.6) * wanderY +
        Math.sin(t * 0.041) * wanderY * 0.28;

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

          if (distance2 < frame.separation2) {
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

    function addCloudHomeForces(index) {
      // A soft ellipsoid around the drifting anchor. Cells move freely inside
      // it and are only steered back when they leave, so the flock churns as a
      // cloud instead of holding a ribbon-shaped target.
      let dx = x[index] - anchorX;
      let dy = y[index] - anchorY;
      let depthScale = frame.cloudRadius / frame.cloudDepth;
      let dz = (z[index] - frame.depthMid) * depthScale;
      let distance = Math.sqrt(dx * dx + dy * dy + dz * dz);

      if (distance > frame.cloudRadius) {
        let pull = (distance - frame.cloudRadius) * DEFAULTS.cloudSpring;
        let inverse = 1 / distance;
        force.x -= dx * inverse * pull;
        force.y -= dy * inverse * pull;
        force.z -= (dz * inverse * pull) / depthScale;
      }

      // A gentle tangential swirl around the anchor keeps the cloud wheeling.
      force.x += -dy * DEFAULTS.cloudSwirl;
      force.y += dx * DEFAULTS.cloudSwirl;

      // A shared drift gives the whole murmuration a sense of travel.
      force.x +=
        (headingX * DEFAULTS.cruiseSpeed - vx[index]) * DEFAULTS.migrationWeight;
      force.y +=
        (headingY * DEFAULTS.cruiseSpeed - vy[index]) * DEFAULTS.migrationWeight;
    }

    function addTurbulenceForce(index) {
      // A slow spatial curl, offset per cell by its phase, so nearby cells
      // wander together while the cloud keeps changing shape.
      const scale = DEFAULTS.turbulenceScale;
      const drift = time * DEFAULTS.turbulenceSpeed;
      const cellPhase = phase[index];

      force.x +=
        Math.sin(y[index] * scale + drift * 0.9 + cellPhase) *
        DEFAULTS.turbulence;
      force.y +=
        Math.cos(x[index] * scale - drift * 1.1 + cellPhase * 1.7) *
        DEFAULTS.turbulence;
      force.z +=
        Math.sin((x[index] + y[index]) * scale + drift * 0.7 + cellPhase) *
        DEFAULTS.turbulence *
        0.5;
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
      if (speed2 > frame.maxSpeed2) {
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
      frame.cloudRadius =
        Math.min(width, height) * DEFAULTS.cloudRadius * cloudScale;
      frame.cloudDepth = depth * DEFAULTS.cloudDepth * cloudScale;
      frame.depthMid = depth * 0.5;
      frame.centreX = width * 0.5;
      frame.centreY = height * 0.5;
      frame.separation2 = DEFAULTS.separation * DEFAULTS.separation;
      frame.maxSpeed2 = DEFAULTS.maxSpeed * DEFAULTS.maxSpeed;

      let centroidX = 0;
      let centroidY = 0;
      for (let i = 0; i < count; i++) {
        force.x = 0;
        force.y = 0;
        force.z = 0;

        if (withNeighbours) addNeighbourForces(i);
        addCloudHomeForces(i);
        addTurbulenceForce(i);
        addContainmentForces(i);
        integrate(i, seconds);
        contain(i);
        centroidX += x[i];
        centroidY += y[i];
      }
      frame.centroidX = centroidX / count;
      frame.centroidY = centroidY / count;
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
      // Form the cloud synchronously before the first paint. The home and
      // turbulence forces alone can gather the cells, so the warm-up skips the
      // neighbour grid and stays cheap even at full density. The number of
      // steps is bounded so a large density cannot stall the page for long.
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
      const radius = Math.min(width, height) * DEFAULTS.cloudRadius * cloudScale;
      const centreX = frame.centroidX || width * 0.5;
      const centreY = frame.centroidY || height * 0.5;

      for (let i = 0; i < count; i++) {
        let perspective = project(i);

        let nearness =
          span > 0.0001 ? (perspective - farthestPerspective) / span : 1;
        let scale = DEFAULTS.sizeMin + (1 - DEFAULTS.sizeMin) * nearness;
        // Fold the distance from the cloud's centre into the opacity: core
        // cells stay dark and the edges fade out, without any texture asset.
        let dx = x[i] - centreX;
        let dy = y[i] - centreY;
        let radial = Math.min(1, Math.sqrt(dx * dx + dy * dy) / radius);
        let feather = 1 - DEFAULTS.edgeFeather * radial;
        let alpha =
          (DEFAULTS.alphaMin + (1 - DEFAULTS.alphaMin) * nearness) * feather;

        // Five positional arguments are deliberate: a record per cell would
        // allocate inside the frame loop, which the spec forbids.
        callback(projected.x, projected.y, i, scale, alpha);
      }
    }

    allocateGrid();
    updateGuidance(0);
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
