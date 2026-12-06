const { test, describe } = require("node:test");
const assert = require("node:assert");
const {
  readHtml,
  readCss,
  getSidebarContent,
  readAsset,
  declarationsFor,
  mediaBlock,
} = require("./helpers");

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
        !button[0].includes("title="),
        `${file} should not duplicate the accessible label as a tooltip title`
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
    assert.match(
      button,
      /width:\s*calc\(var\(--space-6\) - var\(--space-1\)\)/,
      "Control should be a touch smaller than the theme toggle"
    );
    assert.match(
      button,
      /height:\s*calc\(var\(--space-6\) - var\(--space-1\)\)/,
      "Control should be a touch smaller than the theme toggle"
    );
    assert.match(button, /border-radius:\s*50%/, "Control should be round like the toggle");
    assert.match(button, /color:\s*var\(--color-ink-soft\)/, "Control should use the palette");

    const icon = declarationsFor(css, ".flock-pause svg");
    assert.match(
      icon,
      /width:\s*1\.125rem/,
      "The pause glyph should be slightly smaller than the theme glyph"
    );
    assert.match(
      icon,
      /filter:\s*drop-shadow\(/,
      "The pause glyph should take the same glow as the theme glyph"
    );
    assert.match(
      icon,
      /color:\s*var\(--color-glow-ink\)/,
      "The pause glyph should use the display glow ink"
    );

    const focus = declarationsFor(css, ".flock-pause:focus-visible");
    assert.match(focus, /outline:\s*2px solid currentColor/, "Focus should mirror the toggle");
    assert.match(focus, /outline-offset:\s*2px/, "Focus should mirror the toggle");
  });

  test("the pause control tracks the cursor glow like the theme toggle", () => {
    assert.match(
      readAsset("shadow.js"),
      /["']\.flock-pause["']/,
      "shadow.js should update the pause control's glow offsets"
    );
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
  test("the page reveals the control only after the animation is running", () => {
    const script = readAsset("flock.js");
    assert.match(
      script,
      /pauseButton\.hidden\s*=\s*false/,
      "The page should be able to reveal the pause control"
    );
    const warmUp = script.indexOf(".warmUp(");
    const reveal = script.indexOf("syncPauseButton();", warmUp);
    assert.ok(warmUp !== -1, "The page should warm the flock");
    assert.ok(
      reveal !== -1,
      "The control should be revealed only after the flock is ready"
    );
    assert.ok(
      script.indexOf("FlockCore.create(") < reveal,
      "The control should wait for the simulation to exist"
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
