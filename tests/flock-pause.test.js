const { test, describe } = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const { siteDir, readHtml, readCss, getSidebarContent } = require("./helpers");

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

function switcherFor(file) {
  const sidebar = getSidebarContent(readHtml(file));
  const match = sidebar.match(
    /<div class="sidebar-section sidebar-lang-switcher">([\s\S]*?)<\/div>/
  );
  assert.ok(match, `${file} should have a language switcher section`);
  return match[1];
}

const HOMES = [
  ["index.html", "Pausar el movimiento"],
  ["en/index.html", "Pause motion"],
];

const INTERIORS = ["sobre-mi/index.html", "en/about/index.html"];

describe("Flock pause - homepage control", () => {
  for (const [file, label] of HOMES) {
    test(`${file} has a localised pause button beside the theme toggle`, () => {
      const switcher = switcherFor(file);
      const button = switcher.match(/<button[^>]*class="flock-pause"[^>]*>/);

      assert.ok(button, `${file} should have a pause button`);
      assert.ok(
        switcher.indexOf('class="theme-toggle"') <
          switcher.indexOf('class="flock-pause"'),
        `${file} should place the pause control beside the theme toggle`
      );
      assert.match(button[0], /type="button"/, "Pause control should not submit a form");
      assert.match(button[0], /aria-pressed="false"/, "Pause control should start unpressed");
      assert.match(button[0], /\bhidden\b/, "Pause control should start hidden");
      assert.ok(
        button[0].includes(`aria-label="${label}"`),
        `${file} should label the control in its own language`
      );
      assert.ok(
        button[0].includes(`title="${label}"`),
        `${file} should carry a title in its own language`
      );
    });
  }

  for (const file of INTERIORS) {
    test(`${file} has no pause control`, () => {
      const html = readHtml(file);
      assert.ok(!html.includes("flock-pause"), `${file} should not show the control`);
      assert.ok(
        !html.includes("Pausar el movimiento") && !html.includes("Pause motion"),
        `${file} should not carry the pause copy`
      );
    });
  }
});

describe("Flock pause - styles", () => {
  test("the control is quiet, token-sized and uses the theme focus ring", () => {
    const css = readCss();
    const button = declarationsFor(css, ".flock-pause");
    assert.match(button, /width:\s*var\(--space-6\)/, "Control should share the toggle's target");
    assert.match(button, /height:\s*var\(--space-6\)/, "Control should share the toggle's target");
    assert.match(button, /border-radius:\s*50%/, "Control should be round like the toggle");
    assert.match(button, /color:\s*var\(--color-ink-soft\)/, "Control should use the palette");

    const focus = declarationsFor(css, ".flock-pause:focus-visible");
    assert.match(focus, /outline:\s*2px solid currentColor/, "Focus should mirror the toggle");
    assert.match(focus, /outline-offset:\s*2px/, "Focus should mirror the toggle");
  });

  test("the hidden attribute removes the control before the script reveals it", () => {
    const hidden = declarationsFor(readCss(), ".flock-pause[hidden]");
    assert.match(hidden, /display:\s*none/, "Hidden control should not paint");
  });

  test("reduced motion never shows the control", () => {
    const blocks = mediaBlock(readCss(), "@media (prefers-reduced-motion: reduce)");
    const hidden = blocks.some((block) =>
      /display:\s*none/.test(declarationsFor(block, ".flock-pause"))
    );
    assert.ok(hidden, "Reduced motion should hide the control before any script runs");
  });
});

describe("Flock pause - page wiring", () => {
  function readAsset(file) {
    return fs.readFileSync(path.join(siteDir, "assets", file), "utf-8");
  }

  test("the page reveals the control only after the animation is running", () => {
    const script = readAsset("flock.js");
    const reveal = script.indexOf(".hidden = false");
    assert.ok(reveal !== -1, "The page should reveal the pause control");
    assert.ok(
      reveal > script.indexOf("FlockCore.create("),
      "The control should wait for the simulation to exist"
    );
    assert.ok(
      reveal > script.indexOf(".warmUp("),
      "The control should wait for the band to be ready"
    );
  });

  test("the page remembers the pause choice under its own key", () => {
    const script = readAsset("flock.js");
    assert.match(
      script,
      /localStorage\.getItem\(\s*["']flock-paused["']\s*\)/,
      "The saved choice should be read on load"
    );
    assert.match(
      script,
      /localStorage\.setItem\(\s*["']flock-paused["']/,
      "The choice should persist when toggled"
    );
  });

  test("the control toggles core pause and its pressed state", () => {
    const script = readAsset("flock.js");
    assert.match(script, /addEventListener\(\s*["']click["']/, "The control should react to clicks");
    assert.match(script, /\.pause\(\)/, "Pausing should reach the simulation core");
    assert.match(script, /\.resume\(\)/, "Resuming should reach the simulation core");
    assert.match(
      script,
      /aria-pressed/,
      "The pressed state should follow the paused state"
    );
  });
});
