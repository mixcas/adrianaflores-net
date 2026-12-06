const { test, describe } = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const { siteDir, readCss } = require("./helpers");

const FlockCore = require(
  path.join(__dirname, "..", "src", "assets", "flock-core.js")
);

// The mapping must agree with the stylesheet's ink tokens. Reading them from
// the built CSS keeps the tokens the single source of truth at runtime.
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

function tokenValue(declarations, token) {
  const match = declarations.match(new RegExp(`${token}:\\s*([^;]+);`));
  return match ? match[1].trim() : null;
}

describe("Flock theme - ink mapping", () => {
  test("light grounds take the near-black ink", () => {
    assert.strictEqual(FlockCore.inkForTheme("light"), "#111");
  });

  test("dark grounds take the pale ink", () => {
    assert.strictEqual(FlockCore.inkForTheme("dark"), "#e8e6e1");
  });

  test("a missing or unknown theme falls back to the light ink", () => {
    assert.strictEqual(FlockCore.inkForTheme(undefined), "#111");
    assert.strictEqual(FlockCore.inkForTheme(null), "#111");
    assert.strictEqual(FlockCore.inkForTheme("sepia"), "#111");
  });

  test("the mapping introduces no colour beyond the stylesheet tokens", () => {
    const css = readCss();
    assert.strictEqual(
      FlockCore.inkForTheme("light"),
      tokenValue(declarationsFor(css, ":root"), "--color-ink"),
      "Light cells should use the root ink token"
    );
    assert.strictEqual(
      FlockCore.inkForTheme("dark"),
      tokenValue(declarationsFor(css, ':root[data-theme="dark"]'), "--color-ink"),
      "Dark cells should use the dark ink token"
    );
  });
});

describe("Flock page - live theme recolour", () => {
  function readAsset(file) {
    return fs.readFileSync(path.join(siteDir, "assets", file), "utf-8");
  }

  test("the page still reads the live ink token", () => {
    const script = readAsset("flock.js");
    assert.match(
      script,
      /getComputedStyle\([^)]*\)[\s\S]*?getPropertyValue\(\s*["']--color-ink["']\s*\)/,
      "The page should read --color-ink at runtime"
    );
  });

  test("the page falls back to the core mapping when the token is unavailable", () => {
    assert.match(
      readAsset("flock.js"),
      /FlockCore\.inkForTheme\(/,
      "The pure mapping should be the page's fallback"
    );
  });

  test("the page observes the theme attribute, because the toggle emits no event", () => {
    const script = readAsset("flock.js");
    assert.match(script, /MutationObserver/, "The page should observe the root element");
    assert.match(
      script,
      /observe\(\s*document\.documentElement\s*,/,
      "The observer should watch the element that carries data-theme"
    );
    assert.match(
      script,
      /attributeFilter\s*:\s*\[\s*["']data-theme["']\s*\]/,
      "The observer should only react to data-theme"
    );
  });

  test("a theme change rebuilds the soft sprite and repaints at once", () => {
    const script = readAsset("flock.js");
    const observer = script.match(/new window\.MutationObserver[\s\S]*$/);
    assert.ok(observer, "The page should create an observer");
    assert.match(
      observer[0],
      /buildSprite\(\)/,
      "The sprite carries the colour, so it must be rebuilt"
    );
    assert.match(
      observer[0],
      /draw\(\)/,
      "The current frame should repaint immediately, not on the next tick"
    );
  });
});
