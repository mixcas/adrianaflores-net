const { test, describe } = require("node:test");
const assert = require("node:assert");
const path = require("node:path");
const {
  readCss,
  readAsset,
  declarationsFor,
} = require("./helpers");

const FlockCore = require(
  path.join(__dirname, "..", "src", "assets", "flock-core.js")
);

// The core owns the decision, never a palette. Tests inject fixture values,
// and the page supplies the live token (or its documented fallback).
const PALETTE = { light: "#abcdef", dark: "#123456" };

function tokenValue(declarations, token) {
  const match = declarations.match(new RegExp(`${token}:\\s*([^;]+);`));
  return match ? match[1].trim() : null;
}

describe("Flock theme - ink mapping", () => {
  test("light grounds take the light palette entry", () => {
    assert.strictEqual(FlockCore.inkForTheme("light", PALETTE), PALETTE.light);
  });

  test("dark grounds take the dark palette entry", () => {
    assert.strictEqual(FlockCore.inkForTheme("dark", PALETTE), PALETTE.dark);
  });

  test("a missing or unknown theme falls back to the light entry", () => {
    assert.strictEqual(FlockCore.inkForTheme(undefined, PALETTE), PALETTE.light);
    assert.strictEqual(FlockCore.inkForTheme(null, PALETTE), PALETTE.light);
    assert.strictEqual(FlockCore.inkForTheme("sepia", PALETTE), PALETTE.light);
  });

  test("the dark-theme predicate is centralised in the core", () => {
    assert.strictEqual(FlockCore.isDarkTheme("dark"), true);
    assert.strictEqual(FlockCore.isDarkTheme("light"), false);
    assert.strictEqual(FlockCore.isDarkTheme(undefined), false);
  });

  test("the core owns no production colours", () => {
    assert.doesNotMatch(
      readAsset("flock-core.js"),
      /#[0-9a-f]{3,8}\b/i,
      "Palette values belong to the stylesheet, not the core"
    );
  });

  test("the page's last-resort fallback mirrors the stylesheet ink tokens", () => {
    const script = readAsset("flock.js");
    const fallback = script.match(
      /FALLBACK_INK\s*=\s*\{\s*light:\s*["']([^"']+)["'],\s*dark:\s*["']([^"']+)["']/
    );
    assert.ok(fallback, "The page should declare one documented fallback palette");
    const css = readCss();
    assert.strictEqual(
      fallback[1],
      tokenValue(declarationsFor(css, ":root"), "--color-ink"),
      "The light fallback should match the root ink token"
    );
    assert.strictEqual(
      fallback[2],
      tokenValue(declarationsFor(css, ':root[data-theme="dark"]'), "--color-ink"),
      "The dark fallback should match the dark ink token"
    );
  });
});

describe("Flock page - live theme recolour", () => {
  test("the page still reads the live ink token", () => {
    const script = readAsset("flock.js");
    assert.match(
      script,
      /computedStyleValue\(\s*document\.documentElement\s*,\s*["']--color-ink["']\s*\)/,
      "The page should read --color-ink at runtime"
    );
    assert.match(
      script,
      /getComputedStyle\([^)]*\)\.getPropertyValue\(/,
      "The token should come from the live computed style"
    );
  });

  test("the page falls back to the core mapping when the token is unavailable", () => {
    const script = readAsset("flock.js");
    assert.match(
      script,
      /FlockCore\.inkForTheme\(/,
      "The pure mapping should be the page's fallback"
    );
    assert.match(
      script,
      /getAttribute\(\s*["']data-theme["']\s*\)/,
      "The page should hand the raw theme attribute to the core"
    );
    assert.doesNotMatch(
      script,
      /===\s*["']dark["']/,
      "The dark-theme decision belongs to the core, not the page"
    );
  });

  test("the soft sprite tints any CSS colour through a destination-in mask", () => {
    const script = readAsset("flock.js");
    assert.match(
      script,
      /globalCompositeOperation\s*=\s*["']destination-in["']/,
      "The radial alpha should be applied as a mask, not parsed from the colour"
    );
    assert.doesNotMatch(
      script,
      /withAlpha|replace\(\s*\/\^#/,
      "The page should not parse hex colour strings"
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
