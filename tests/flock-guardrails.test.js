const { test, describe } = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const { siteDir, readCss } = require("./helpers");

const FlockCore = require(
  path.join(__dirname, "..", "src", "assets", "flock-core.js")
);

function positions(simulation) {
  const cells = [];
  simulation.eachPosition((x, y) => cells.push([x, y]));
  return cells;
}

function makeSimulation(seed, count = 1000) {
  const simulation = FlockCore.create({
    seed,
    width: 1000,
    height: 700,
    count,
  });
  simulation.warmUp(1);
  return simulation;
}

function readAsset(file) {
  return fs.readFileSync(path.join(siteDir, "assets", file), "utf-8");
}

function declarationsFor(css, selector) {
  const withoutComments = css.replace(/\/\*[\s\S]*?\*\//g, "");
  const rules = [...withoutComments.matchAll(/([^{}]+)\{([^}]*)\}/g)];
  const declarations = [];
  for (const [, selectorList, ruleDeclarations] of rules) {
    const selectors = selectorList.split(",").map((s) => s.trim());
    if (selectors.includes(selector)) declarations.push(ruleDeclarations);
  }
  return declarations.join("\n");
}

function mediaBlock(css, query) {
  const blocks = [];
  let cursor = 0;
  while ((cursor = css.indexOf(query, cursor)) !== -1) {
    const open = css.indexOf("{", cursor);
    let depth = 1;
    let end = open + 1;
    while (end < css.length && depth > 0) {
      if (css[end] === "{") depth++;
      else if (css[end] === "}") depth--;
      end++;
    }
    blocks.push(css.slice(open + 1, end - 1));
    cursor = end;
  }
  return blocks;
}

describe("Flock core - density governor", () => {
  test("slow opening frames reduce the cell count once and keep it reduced", () => {
    const simulation = makeSimulation(51015);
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
    const simulation = makeSimulation(51015);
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
    const simulation = makeSimulation(51015);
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
    const simulation = makeSimulation(8675309);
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
    const resumed = makeSimulation(24680);
    const direct = makeSimulation(24680);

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
      /reducedMotion\.addEventListener\(\s*["']change["']/,
      "A preference change while the page is open should be observed"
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
});
