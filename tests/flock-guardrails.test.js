const { test, describe } = require("node:test");
const assert = require("node:assert");
const path = require("node:path");
const {
  readCss,
  readAsset,
  declarationsFor,
  mediaBlock,
  positions,
  makeSimulation,
} = require("./helpers");

const FlockCore = require(
  path.join(__dirname, "..", "src", "assets", "flock-core.js")
);

function openingSimulation(seed) {
  return makeSimulation({
    seed,
    width: 1000,
    height: 700,
    count: 1000,
    warmUpSeconds: 1,
  });
}

describe("Flock core - density governor", () => {
  test("slow opening frames reduce the cell count once and keep it reduced", () => {
    const simulation = openingSimulation(51015);
    const initial = simulation.count;

    // Twenty frames per second for several seconds: clearly slow.
    for (let frame = 0; frame < 120; frame++) simulation.step(0.05);

    assert.ok(
      simulation.count < initial,
      `Slow frames should step the density down, got ${simulation.count} of ${initial}`
    );
    assert.ok(simulation.count > 0, "The reduced flock should still hold cells");

    const reduced = simulation.count;
    for (let frame = 0; frame < 120; frame++) simulation.step(0.05);

    assert.strictEqual(
      simulation.count,
      reduced,
      "The density should step down once and stay down for the visit"
    );
  });

  test("a smooth opening never reduces the density", () => {
    const simulation = openingSimulation(51015);
    const initial = simulation.count;

    // Sixty frames per second for well past the opening window.
    for (let frame = 0; frame < 600; frame++) simulation.step(1 / 60);

    assert.strictEqual(
      simulation.count,
      initial,
      "A healthy frame rate should keep the full density"
    );
  });

  test("slow frames after a smooth opening do not reduce a settled visit", () => {
    const simulation = openingSimulation(51015);
    const initial = simulation.count;

    for (let frame = 0; frame < 300; frame++) simulation.step(1 / 60);
    const settled = simulation.count;

    for (let frame = 0; frame < 120; frame++) simulation.step(0.05);

    assert.strictEqual(
      simulation.count,
      settled,
      "The governor watches the opening seconds, not the whole visit"
    );
    assert.strictEqual(initial, settled);
  });

  test("the tuning lives in the core defaults", () => {
    const defaults = FlockCore.defaults;
    assert.ok(defaults.governorWindow > 0, "The opening window should be tunable");
    assert.ok(defaults.governorSlowFrame > 0, "The slow-frame threshold should be tunable");
    assert.ok(
      defaults.governorDensity > 0 && defaults.governorDensity < 1,
      "The reduced density should be a share below the full count"
    );
  });
});

describe("Flock core - visibility lifecycle", () => {
  test("a hidden flock advances nothing", () => {
    const simulation = makeSimulation({ seed: 8675309, width: 1000, height: 700, count: 1000, warmUpSeconds: 1 });
    simulation.setHidden(true);
    const held = positions(simulation);

    for (let frame = 0; frame < 600; frame++) simulation.step(1 / 60);

    assert.deepStrictEqual(
      positions(simulation),
      held,
      "A hidden flock should not simulate"
    );

    simulation.setHidden(false);
    simulation.step(1 / 60);

    assert.notDeepStrictEqual(
      positions(simulation),
      held,
      "Returning to the tab should resume motion"
    );
  });

  test("returning to the tab resumes without a visible jump", () => {
    const resumed = makeSimulation({ seed: 24680, width: 1000, height: 700, count: 1000, warmUpSeconds: 1 });
    const direct = makeSimulation({ seed: 24680, width: 1000, height: 700, count: 1000, warmUpSeconds: 1 });

    resumed.setHidden(true);
    for (let frame = 0; frame < 600; frame++) resumed.step(1 / 60);
    resumed.setHidden(false);

    // A tab left hidden for seconds hands the loop one huge clock reading.
    resumed.step(5);
    direct.step(0.1);

    assert.deepStrictEqual(
      positions(resumed),
      positions(direct),
      "The return frame should advance by the clamp, not the whole hidden interval"
    );
  });
});

describe("Flock page - live reduced motion", () => {
  test("the page listens for reduced-motion changes", () => {
    const script = readAsset("flock.js");
    assert.match(
      script,
      /function onMediaChange\(/,
      "Media-query listeners should register through one helper"
    );
    assert.match(
      script,
      /onMediaChange\(\s*reducedMotion\s*,\s*onReducedMotionChange\s*\)/,
      "A preference change while the page is open should be observed"
    );
    assert.match(
      script,
      /\.addEventListener\(\s*["']change["']/,
      "The helper should use addEventListener when available"
    );
    assert.match(
      script,
      /\.addListener\(/,
      "The helper should fall back to addListener where needed"
    );
  });

  test("enabling reduced motion tears down the animation and the control", () => {
    const script = readAsset("flock.js");
    assert.match(
      script,
      /if\s*\(\s*reducedMotion\.matches\s*\)\s*\{\s*stop\(\);/,
      "Enabling reduced motion should stop the flock"
    );
    assert.match(script, /cancelAnimationFrame\(/, "The frame loop should stop");
    assert.match(script, /clearRect\(/, "The canvas content should be removed");
    assert.match(
      script,
      /pauseButton\.hidden\s*=\s*true/,
      "The pause control should disappear with the animation"
    );
  });

  test("disabling reduced motion rebuilds the flock and restores the control", () => {
    const script = readAsset("flock.js");
    assert.match(
      script,
      /else\s*\{\s*start\(\);/,
      "Disabling reduced motion should rebuild the flock"
    );
    assert.match(script, /storedPause\(\)/, "The rebuild should respect the saved pause choice");
    assert.match(
      script,
      /pauseButton\.hidden\s*=\s*false/,
      "The rebuilt flock should reveal the control again"
    );
  });

  test("the stylesheet still hides the layer and control for reduced motion", () => {
    const blocks = mediaBlock(readCss(), "@media (prefers-reduced-motion: reduce)");
    assert.ok(
      blocks.some((block) =>
        /display:\s*none/.test(declarationsFor(block, ".flock-layer"))
      ),
      "Reduced motion should hide the layer before any script runs"
    );
    assert.ok(
      blocks.some((block) =>
        /display:\s*none/.test(declarationsFor(block, ".flock-pause"))
      ),
      "Reduced motion should hide the control before any script runs"
    );
  });
});

describe("Flock page - visibility wiring", () => {
  test("the page stops and restarts with document visibility", () => {
    const script = readAsset("flock.js");
    assert.match(
      script,
      /addEventListener\(\s*["']visibilitychange["']/,
      "The page should react when the tab is hidden or shown"
    );
    assert.match(script, /document\.hidden/, "The page should read the document visibility");
    assert.match(script, /\.setHidden\(/, "Visibility should reach the simulation core");
    assert.match(
      script,
      /lastFrame\s*=\s*0/,
      "The clock should reset on return so the flock does not jump"
    );
  });

  test("a hidden tab never reveals or keeps the pause control", () => {
    const script = readAsset("flock.js");
    assert.match(
      script,
      /function syncPauseButton\(\)/,
      "One helper should decide whether the control is visible"
    );
    const helper = script.match(/function syncPauseButton\(\)[\s\S]*?\n  \}/);
    assert.ok(helper, "The control-visibility helper should exist");
    assert.match(helper[0], /!hidden/, "A hidden tab should hide the control");
    assert.match(
      helper[0],
      /reducedMotion\.matches/,
      "Reduced motion should hide the control"
    );
    assert.match(
      helper[0],
      /pauseButton\.hidden\s*=\s*false/,
      "A running, visible flock should reveal the control"
    );
    assert.match(
      helper[0],
      /pauseButton\.hidden\s*=\s*true/,
      "A hidden or still page should hide the control"
    );
    const visibility = script.match(/function onVisibilityChange\(\)[\s\S]*?\n  \}/);
    assert.ok(visibility, "The visibility handler should exist");
    assert.match(
      visibility[0],
      /syncPauseButton\(\)/,
      "Changing visibility should re-evaluate the control"
    );
  });
});
