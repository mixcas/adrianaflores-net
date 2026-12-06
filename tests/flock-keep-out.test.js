const { test, describe } = require("node:test");
const assert = require("node:assert");
const path = require("node:path");
const { positions, readAsset } = require("./helpers");

const FlockCore = require(
  path.join(__dirname, "..", "src", "assets", "flock-core.js")
);

function rect(x, y, width, height) {
  return { x, y, width, height };
}

function isInside(rectangle, x, y) {
  return (
    x > rectangle.x &&
    x < rectangle.x + rectangle.width &&
    y > rectangle.y &&
    y < rectangle.y + rectangle.height
  );
}

function cellsInside(cells, rectangles) {
  const found = [];
  for (const [x, y] of cells) {
    for (const rectangle of rectangles) {
      if (isInside(rectangle, x, y)) {
        found.push({ x, y, rectangle });
        break;
      }
    }
  }
  return found;
}

describe("Flock core - keep-out zones", () => {
  test("setKeepOut immediately clears a zone the band already occupies", () => {
    const width = 1200;
    const height = 800;
    const simulation = FlockCore.create({
      seed: 1417,
      width,
      height,
      count: 600,
    });
    simulation.warmUp(2.5);

    const zone = rect(width * 0.3, height * 0.3, width * 0.4, height * 0.4);
    const before = cellsInside(positions(simulation), [zone]);
    assert.ok(
      before.length > 0,
      "The warmed-up band should overlap the zone before it is declared"
    );

    simulation.setKeepOut([zone]);

    assert.deepStrictEqual(
      cellsInside(positions(simulation), [zone]),
      [],
      "Declaring a zone should move every cell out of it at once"
    );
  });

  test("no projected cell sits inside a zone on any frame of a long run", () => {
    const width = 1100;
    const height = 760;
    const simulation = FlockCore.create({
      seed: 908172,
      width,
      height,
      count: 500,
    });

    const zones = [
      rect(width * 0.62, height * 0.12, width * 0.24, height * 0.16),
      rect(width * 0.1, height * 0.58, width * 0.2, height * 0.22),
    ];

    simulation.setKeepOut(zones);
    simulation.warmUp(2.5);

    for (let frame = 0; frame < 2400; frame++) {
      simulation.step(1 / 60);
      const cells = positions(simulation);
      assert.strictEqual(
        cells.length,
        simulation.count,
        `The flock emptied on frame ${frame}`
      );
      const intruders = cellsInside(cells, zones);
      assert.deepStrictEqual(
        intruders,
        [],
        `A cell entered a keep-out zone on frame ${frame}`
      );
      for (const [x, y] of cells) {
        assert.ok(
          x >= -0.001 && x <= width + 0.001 && y >= -0.001 && y <= height + 0.001,
          `A cell left the viewport on frame ${frame}`
        );
      }
    }

    const stillClear = cellsInside(positions(simulation), zones);
    assert.deepStrictEqual(stillClear, [], "The zones should still be clear at the end");

    // The flock must still hold a band, not have been frozen or emptied.
    const cells = positions(simulation);
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const [x, y] of cells) {
      minX = Math.min(minX, x);
      maxX = Math.max(maxX, x);
      minY = Math.min(minY, y);
      maxY = Math.max(maxY, y);
    }
    assert.ok(
      Math.hypot(maxX - minX, maxY - minY) > 10,
      "The flock should still hold a visible band after avoiding the zones"
    );
  });

  test("a zone spanning the viewport never pushes cells off-canvas", () => {
    const width = 900;
    const height = 640;
    const simulation = FlockCore.create({
      seed: 8080,
      width,
      height,
      count: 500,
    });

    // Covers the whole viewport, so it cannot be avoided. The flock should
    // stay on-canvas rather than being pushed past an edge trying to escape.
    const zone = rect(-40, -40, width + 80, height + 80);
    simulation.setKeepOut([zone]);
    simulation.warmUp(2);

    for (let frame = 0; frame < 600; frame++) {
      simulation.step(1 / 60);
      const cells = positions(simulation);
      assert.strictEqual(cells.length, simulation.count);
      for (const [x, y] of cells) {
        assert.ok(
          x >= -0.001 && x <= width + 0.001 && y >= -0.001 && y <= height + 0.001,
          `A cell left the viewport on frame ${frame} at ${x},${y}`
        );
      }
    }

    // A zone covering one axis but not the other is still avoidable.
    const halfZone = rect(-20, height * 0.2, width + 40, height * 0.3);
    simulation.setKeepOut([halfZone]);
    for (let frame = 0; frame < 300; frame++) {
      simulation.step(1 / 60);
      const cells = positions(simulation);
      assert.deepStrictEqual(
        cellsInside(cells, [halfZone]),
        [],
        `Cells left the viewport-spanning zone on frame ${frame}`
      );
    }
  });

  test("updated zones are respected after a resize", () => {
    const simulation = FlockCore.create({
      seed: 6611,
      width: 1200,
      height: 800,
      count: 400,
    });
    simulation.setKeepOut([
      rect(400, 200, 260, 180),
      rect(120, 520, 200, 140),
    ]);
    simulation.warmUp(2);
    simulation.resize(460, 680);

    const zones = [
      rect(40, 140, 220, 150),
      rect(250, 440, 160, 140),
    ];
    simulation.setKeepOut(zones);

    for (let frame = 0; frame < 900; frame++) {
      simulation.step(1 / 60);
      if (frame % 30 !== 0) continue;
      assert.deepStrictEqual(
        cellsInside(positions(simulation), zones),
        [],
        `A cell entered an updated zone on frame ${frame}`
      );
    }
  });

  test("an empty keep-out list leaves the flock free to move", () => {
    const simulation = FlockCore.create({
      seed: 312,
      width: 900,
      height: 640,
      count: 300,
    });
    simulation.setKeepOut([rect(100, 100, 200, 150)]);
    simulation.warmUp(2);
    simulation.setKeepOut([]);

    const before = positions(simulation);
    for (let frame = 0; frame < 120; frame++) simulation.step(1 / 60);
    const after = positions(simulation);

    let moved = 0;
    for (let index = 0; index < before.length; index++) {
      if (before[index][0] !== after[index][0] || before[index][1] !== after[index][1]) {
        moved++;
      }
    }
    assert.ok(
      moved > before.length * 0.9,
      "Clearing the zones should not stop the flock"
    );
  });
});

describe("Flock core - keep-out API", () => {
  test("the core exposes setKeepOut and keeps its existing surface", () => {
    const simulation = FlockCore.create({
      seed: 1,
      width: 800,
      height: 600,
      count: 10,
    });
    assert.strictEqual(typeof simulation.setKeepOut, "function");
    assert.strictEqual(typeof simulation.step, "function");
    assert.strictEqual(typeof simulation.warmUp, "function");
    assert.strictEqual(typeof simulation.resize, "function");
    assert.strictEqual(typeof simulation.eachPosition, "function");
    assert.ok(FlockCore.defaults, "The tuning block should stay reachable");
  });
});

describe("Flock page - keep-out measuring wiring", () => {
  test("the page measures the name and the visible desktop navigation", () => {
    const script = readAsset("flock.js");
    assert.match(script, /setKeepOut\s*\(/, "The page should pass zones to the core");
    assert.match(script, /\.site-title/, "The name should always be a keep-out zone");
    assert.match(script, /\.top-link/, "The top-bar link should be a desktop zone");
    assert.match(script, /\.sidebar-label/, "Sidebar labels should be desktop zones");
    assert.match(script, /\.sidebar-link/, "Sidebar links should be desktop zones");
    assert.match(
      script,
      /min-width:\s*769px/,
      "Navigation zones should only apply on the desktop layout"
    );
    assert.match(
      script,
      /getBoundingClientRect/,
      "Zones should be measured from the live layout"
    );
  });

  test("the page re-measures zones after fonts, on resize and across the breakpoint", () => {
    const script = readAsset("flock.js");
    assert.match(script, /document\.fonts/, "Zone measuring should wait for the fonts");
    assert.match(script, /\.ready/, "Zone measuring should run once fonts are ready");
    assert.match(
      script,
      /addEventListener\(\s*["']resize["']/,
      "Zones should be re-measured when the viewport resizes"
    );
    assert.match(
      script,
      /matchMedia\(\s*["']\(min-width:\s*769px\)["']\s*\)/,
      "The page should watch the desktop breakpoint explicitly"
    );
    assert.match(
      script,
      /addEventListener\(\s*["']change["']/,
      "Crossing the breakpoint should trigger a re-measure"
    );
  });
});
