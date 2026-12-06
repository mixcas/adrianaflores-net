const { test, describe } = require("node:test");
const assert = require("node:assert");
const path = require("node:path");
const { positions, readAsset } = require("./helpers");

const FlockCore = require(
  path.join(__dirname, "..", "src", "assets", "flock-core.js")
);

function bounds(cells) {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const [x, y] of cells) {
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  return { minX, maxX, minY, maxY, width: maxX - minX, height: maxY - minY };
}

// Ratio of the two principal spreads. A value near 1 is a round cloud;
// a larger value means the cells are stretched into a band.
function principalAxisRatio(cells) {
  const count = cells.length;
  let meanX = 0;
  let meanY = 0;
  for (const [x, y] of cells) {
    meanX += x;
    meanY += y;
  }
  meanX /= count;
  meanY /= count;

  let xx = 0;
  let yy = 0;
  let xy = 0;
  for (const [x, y] of cells) {
    const dx = x - meanX;
    const dy = y - meanY;
    xx += dx * dx;
    yy += dy * dy;
    xy += dx * dy;
  }
  xx /= count;
  yy /= count;
  xy /= count;

  const trace = xx + yy;
  const determinant = xx * yy - xy * xy;
  const spread = Math.sqrt(Math.max(0, (trace * trace) / 4 - determinant));
  const major = trace / 2 + spread;
  const minor = trace / 2 - spread;
  if (!(minor > 0.01)) return Infinity;
  return Math.sqrt(major / minor);
}

describe("Flock core - one band", () => {
  test("a cold start becomes one compact band within a bounded warm-up", () => {
    const width = 1200;
    const height = 800;
    const simulation = FlockCore.create({
      seed: 20260516,
      width,
      height,
      count: 600,
    });

    simulation.warmUp(3);

    const cells = positions(simulation);
    const box = bounds(cells);

    assert.ok(
      box.width < width * 0.75,
      `Warm-up should gather the cells horizontally, got ${Math.round(box.width)}px`
    );
    assert.ok(
      box.height < height * 0.75,
      `Warm-up should gather the cells vertically, got ${Math.round(box.height)}px`
    );
    assert.ok(
      principalAxisRatio(cells) > 1.2,
      "The gathered cells should read as a stretched band, not a round cloud"
    );
    assert.strictEqual(cells.length, simulation.count);
  });

  test("the band keeps moving after warm-up rather than freezing", () => {
    const simulation = FlockCore.create({
      seed: 77,
      width: 1000,
      height: 700,
      count: 400,
    });
    simulation.warmUp(2);
    const before = positions(simulation);
    for (let frame = 0; frame < 120; frame++) simulation.step(1 / 60);
    const after = positions(simulation);

    let moved = 0;
    for (let i = 0; i < before.length; i++) {
      if (before[i][0] !== after[i][0] || before[i][1] !== after[i][1]) moved++;
    }
    assert.ok(
      moved > before.length * 0.9,
      "Most cells should still be moving two seconds after warm-up"
    );
  });
});

describe("Flock core - containment", () => {
  test("every cell stays inside the viewport on every frame of a long run", () => {
    const width = 1000;
    const height = 700;
    const simulation = FlockCore.create({
      seed: 5150,
      width,
      height,
      count: 400,
    });
    simulation.warmUp(2);

    for (let frame = 0; frame < 2400; frame++) {
      simulation.step(1 / 60);
      const cells = positions(simulation);
      assert.strictEqual(
        cells.length,
        simulation.count,
        `The flock emptied on frame ${frame}`
      );
      const box = bounds(cells);
      assert.ok(
        box.minX >= -0.001,
        `Cell left the viewport at x=${box.minX} on frame ${frame}`
      );
      assert.ok(
        box.maxX <= width + 0.001,
        `Cell left the viewport at x=${box.maxX} on frame ${frame}`
      );
      assert.ok(
        box.minY >= -0.001,
        `Cell left the viewport at y=${box.minY} on frame ${frame}`
      );
      assert.ok(
        box.maxY <= height + 0.001,
        `Cell left the viewport at y=${box.maxY} on frame ${frame}`
      );
    }

    const cells = positions(simulation);
    const box = bounds(cells);
    assert.ok(
      Math.hypot(box.width, box.height) > 10,
      "The flock should still hold a visible band after a long run"
    );
  });

  test("a resize folds the flock back into the new viewport", () => {
    const simulation = FlockCore.create({
      seed: 424242,
      width: 1200,
      height: 800,
      count: 300,
    });
    simulation.warmUp(2);
    simulation.resize(420, 640);

    for (let frame = 0; frame < 600; frame++) simulation.step(1 / 60);

    const box = bounds(positions(simulation));
    assert.ok(box.minX >= -0.001 && box.maxX <= 420.001, "Cells stay within the new width");
    assert.ok(box.minY >= -0.001 && box.maxY <= 640.001, "Cells stay within the new height");
  });
});

describe("Flock core - perspective depth", () => {
  test("cells report a size and opacity that grow as they come closer", () => {
    const simulation = FlockCore.create({
      seed: 31337,
      width: 900,
      height: 600,
      count: 500,
    });
    simulation.warmUp(2);

    const samples = [];
    simulation.eachPosition((x, y, index, scale, alpha) => {
      samples.push({ scale, alpha });
    });

    let minScale = Infinity;
    let maxScale = -Infinity;
    let minAlpha = Infinity;
    let maxAlpha = -Infinity;
    for (const { scale, alpha } of samples) {
      assert.ok(scale > 0 && scale <= 1, `Scale should be a positive fraction, got ${scale}`);
      assert.ok(alpha > 0 && alpha <= 1, `Alpha should be a positive fraction, got ${alpha}`);
      minScale = Math.min(minScale, scale);
      maxScale = Math.max(maxScale, scale);
      minAlpha = Math.min(minAlpha, alpha);
      maxAlpha = Math.max(maxAlpha, alpha);
    }

    assert.ok(
      maxScale - minScale > 0.1,
      "Near and far cells should differ noticeably in size"
    );
    assert.ok(
      maxAlpha - minAlpha > 0.1,
      "Near and far cells should differ noticeably in opacity"
    );

    let covariance = 0;
    const meanScale = samples.reduce((sum, s) => sum + s.scale, 0) / samples.length;
    const meanAlpha = samples.reduce((sum, s) => sum + s.alpha, 0) / samples.length;
    for (const { scale, alpha } of samples) {
      covariance += (scale - meanScale) * (alpha - meanAlpha);
    }
    assert.ok(
      covariance > 0,
      "The larger, nearer cells should also be the more opaque ones"
    );

    const first = positions(simulation);
    const nearer = samples
      .map((sample, index) => ({ ...sample, index }))
      .sort((a, b) => b.scale - a.scale)[0];
    assert.ok(
      first[nearer.index][0] >= 0 && first[nearer.index][0] <= 900,
      "Projected positions should stay on the canvas"
    );
  });
});

describe("Flock core - band feathering", () => {
  // Distance of each projected cell from the band's principal axis, which is
  // the visible core of the ribbon. This is observable output, not an
  // internal world array.
  function coreOffsets(cells) {
    const count = cells.length;
    let meanX = 0;
    let meanY = 0;
    for (const [x, y] of cells) {
      meanX += x;
      meanY += y;
    }
    meanX /= count;
    meanY /= count;

    let xx = 0;
    let yy = 0;
    let xy = 0;
    for (const [x, y] of cells) {
      const dx = x - meanX;
      const dy = y - meanY;
      xx += dx * dx;
      yy += dy * dy;
      xy += dx * dy;
    }

    const angle = 0.5 * Math.atan2(2 * xy, xx - yy);
    const axisX = Math.cos(angle);
    const axisY = Math.sin(angle);
    return cells.map(([x, y]) =>
      Math.abs(-(x - meanX) * axisY + (y - meanY) * axisX)
    );
  }

  test("opacity falls from the band core toward its feathered edges", () => {
    const simulation = FlockCore.create({
      seed: 20260517,
      width: 1200,
      height: 800,
      count: 1600,
    });
    simulation.warmUp(3);

    const cells = positions(simulation);
    const offsets = coreOffsets(cells);
    const samples = [];
    simulation.eachPosition((x, y, index, scale, alpha) => {
      samples.push({ index, scale, alpha, offset: offsets[index] });
    });

    // Compare core and edge cells at the same depth, so the depth falloff
    // cannot account for the difference.
    const byScale = [...samples].sort((a, b) => a.scale - b.scale);
    const buckets = 4;
    const bucketSize = Math.floor(byScale.length / buckets);
    for (let bucket = 0; bucket < buckets; bucket++) {
      const slice = byScale.slice(
        bucket * bucketSize,
        bucket === buckets - 1 ? byScale.length : (bucket + 1) * bucketSize
      );
      slice.sort((a, b) => a.offset - b.offset);
      const half = Math.floor(slice.length / 2);
      const coreAlpha =
        slice.slice(0, half).reduce((sum, s) => sum + s.alpha, 0) / half;
      const edgeAlpha =
        slice.slice(-half).reduce((sum, s) => sum + s.alpha, 0) / half;
      assert.ok(
        coreAlpha > edgeAlpha,
        `Depth bucket ${bucket} should be more opaque at the core (${coreAlpha.toFixed(
          3
        )}) than at the edge (${edgeAlpha.toFixed(3)})`
      );
    }
  });
});

describe("Flock core - determinism", () => {
  test("a fixed seed reproduces the same warm-up and run twice", () => {
    const options = { seed: 90210, width: 1100, height: 700, count: 350 };
    const first = FlockCore.create(options);
    const second = FlockCore.create(options);

    first.warmUp(2.5);
    second.warmUp(2.5);
    for (let frame = 0; frame < 300; frame++) {
      first.step(1 / 60);
      second.step(1 / 60);
    }

    assert.deepStrictEqual(
      positions(second),
      positions(first),
      "The same seed, warm-up and frames should produce the same band"
    );
  });

  test("different seeds produce different runs", () => {
    const first = FlockCore.create({ seed: 1, width: 900, height: 600, count: 200 });
    const second = FlockCore.create({ seed: 2, width: 900, height: 600, count: 200 });
    first.warmUp(2);
    second.warmUp(2);
    assert.notDeepStrictEqual(positions(first), positions(second));
  });

  test("the defaults carry the desktop and small-screen densities", () => {
    assert.ok(FlockCore.defaults, "The tuning block should be reachable from the page script");
    assert.ok(
      FlockCore.defaults.countDesktop >= 8000 &&
        FlockCore.defaults.countDesktop <= 12000,
      "Desktop should carry roughly ten thousand cells"
    );
    assert.ok(
      FlockCore.defaults.countSmall < FlockCore.defaults.countDesktop,
      "Small screens should carry fewer cells"
    );
  });
});

describe("Flock page - murmuration wiring", () => {
  test("the page warms the band before its first frame and seeds each visit", () => {
    const script = readAsset("flock.js");
    assert.match(script, /\.warmUp\(/, "The page should warm the flock before painting");
    assert.match(script, /Date\.now\(\)/, "Each visit should derive a fresh seed from the clock");
    assert.ok(
      script.indexOf(".warmUp(") < script.lastIndexOf("requestAnimationFrame(tick)"),
      "Warm-up should happen before the first animation frame"
    );
  });

  test("the page reads its density and size tuning from the core defaults", () => {
    const script = readAsset("flock.js");
    assert.match(script, /FlockCore\.defaults/, "Tuning should live in one place");
    assert.match(script, /countSmall/, "Small screens should ask for fewer cells");
    assert.match(script, /countDesktop/, "Desktop should ask for the full density");
  });
});
