const { test } = require("node:test");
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

test("a cell advances deterministically from a fixed seed", () => {
  const options = { seed: 123456789, width: 800, height: 600, count: 1 };
  const first = FlockCore.create(options);
  const second = FlockCore.create(options);

  const start = positions(first);
  assert.deepStrictEqual(
    positions(second),
    start,
    "The same seed should place the cell in the same spot"
  );

  for (let frame = 0; frame < 60; frame++) {
    first.step(1 / 60);
    second.step(1 / 60);
  }

  const end = positions(first);
  assert.deepStrictEqual(
    positions(second),
    end,
    "The same seed and steps should produce the same run twice"
  );
  assert.notStrictEqual(
    end[0][0],
    start[0][0],
    "The cell should have drifted after a second"
  );
});
