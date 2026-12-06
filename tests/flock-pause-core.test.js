const { test, describe } = require("node:test");
const assert = require("node:assert");
const path = require("node:path");

const FlockCore = require(
  path.join(__dirname, "..", "src", "assets", "flock-core.js")
);

function positions(simulation) {
  const cells = [];
  simulation.eachPosition((x, y) => cells.push([x, y]));
  return cells;
}

function makeSimulation(seed) {
  const simulation = FlockCore.create({
    seed,
    width: 1000,
    height: 700,
    count: 300,
  });
  simulation.warmUp(2);
  return simulation;
}

describe("Flock core - pause and resume", () => {
  test("pausing holds every cell in place", () => {
    const simulation = makeSimulation(4242);
    const before = positions(simulation);

    simulation.pause();
    for (let frame = 0; frame < 300; frame++) simulation.step(1 / 60);

    assert.deepStrictEqual(
      positions(simulation),
      before,
      "A paused flock should not advance"
    );
  });

  test("resuming continues from the held frame", () => {
    const simulation = makeSimulation(4242);
    simulation.pause();
    for (let frame = 0; frame < 300; frame++) simulation.step(1 / 60);
    const held = positions(simulation);

    simulation.resume();
    simulation.step(1 / 60);

    assert.notDeepStrictEqual(
      positions(simulation),
      held,
      "A resumed flock should move again"
    );
  });

  test("a paused interval does not cause a jump when motion resumes", () => {
    const paused = makeSimulation(90210);
    const direct = makeSimulation(90210);

    paused.pause();
    for (let frame = 0; frame < 600; frame++) paused.step(1 / 60);
    paused.resume();

    for (let frame = 0; frame < 90; frame++) {
      paused.step(1 / 60);
      direct.step(1 / 60);
    }

    assert.deepStrictEqual(
      positions(paused),
      positions(direct),
      "A pause should not consume simulation time"
    );
  });
});
