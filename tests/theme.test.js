const { test, describe } = require("node:test");
const assert = require("node:assert");
const { readHtml, readCss, getSidebarContent } = require("./helpers");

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

describe("Theme - switcher", () => {
  test("theme toggle sits beside the language switcher in both languages", () => {
    const cases = [
      ["index.html", "(english)", "Tema oscuro"],
      ["en/index.html", "(español)", "Dark theme"],
    ];

    for (const [file, languageLabel, themeLabel] of cases) {
      const sidebar = getSidebarContent(readHtml(file));
      const switcher = sidebar.match(
        /<div class="sidebar-section sidebar-lang-switcher">([\s\S]*?)<\/div>/
      );
      assert.ok(switcher, `${file} should have a language switcher section`);
      assert.ok(
        switcher[1].includes(languageLabel),
        `${file} should keep the language switcher link`
      );
      assert.ok(
        switcher[1].includes('class="theme-toggle"'),
        `${file} should put the theme toggle next to the language switcher`
      );
      assert.ok(
        switcher[1].includes(`aria-label="${themeLabel}"`),
        `${file} should label the toggle in its own language`
      );
    }
  });

  test("toggle uses the Phosphor circle-half-tilt SVG", () => {
    const sidebar = getSidebarContent(readHtml("index.html"));
    const button = sidebar.match(
      /<button[^>]*class="theme-toggle"[^>]*>[\s\S]*?<\/button>/
    );
    assert.ok(button, "Theme toggle button should exist");

    const svg = button[0];
    assert.ok(svg.includes('viewBox="0 0 256 256"'), "Icon should use Phosphor's viewBox");
    assert.ok(
      svg.includes("M201.54,54.46A104,104,0,0,0,54.46,201.54"),
      "Icon path should be Phosphor circle-half-tilt"
    );
    assert.ok(svg.includes('aria-hidden="true"'), "Decorative icon should be hidden from AT");
  });

  test("toggle is a button with an exposed pressed state", () => {
    const sidebar = getSidebarContent(readHtml("index.html"));
    const button = sidebar.match(/<button[^>]*class="theme-toggle"[^>]*>/);
    assert.ok(button, "Theme toggle button should exist");
    assert.ok(/type="button"/.test(button[0]), "Toggle should not submit a form");
    assert.ok(/aria-pressed="true"/.test(button[0]), "Toggle should start pressed in the dark default");
  });

  test("theme is applied before the stylesheet loads", () => {
    const html = readHtml("index.html");
    const head = html.slice(0, html.indexOf("</head>"));

    assert.ok(head.includes("localStorage.getItem('theme')"), "Saved theme should be read");
    assert.ok(
      !head.includes("prefers-color-scheme"),
      "First visit should not follow the system preference"
    );
    assert.ok(
      head.includes("theme = 'dark'"),
      "First visit should default to the dark theme"
    );
    assert.ok(
      head.indexOf("localStorage.getItem('theme')") < head.indexOf("/assets/style.css"),
      "Theme script should run before the stylesheet so nothing flashes"
    );
    assert.ok(
      head.includes('<meta name="theme-color" content="#141414">'),
      "Browser chrome should start with the dark theme colour"
    );
  });

  test("clicking the toggle swaps the theme and remembers it", () => {
    const html = readHtml("index.html");
    assert.ok(
      html.includes("themeToggle.addEventListener('click'"),
      "Toggle should react to clicks"
    );
    assert.ok(html.includes("localStorage.setItem('theme', next)"), "Choice should persist");
    assert.ok(
      html.includes("themeToggle.setAttribute('aria-pressed'"),
      "Pressed state should follow the active theme"
    );
  });
});

describe("Theme - colours", () => {
  test("light palette is defined as colour roles", () => {
    const root = declarationsFor(readCss(), ":root");
    assert.ok(root.includes("color-scheme: light"), "Light is the default scheme");
    assert.ok(root.includes("--color-bg: #fff"), "Page ground should be tokenised");
    assert.ok(root.includes("--color-ink: #111"), "Body ink should be tokenised");
    assert.ok(root.includes("--color-ink-soft: #333"), "Soft ink should be tokenised");
    assert.ok(root.includes("--color-ink-muted: #555"), "Muted ink should be tokenised");
  });

  test("dark theme restates the palette and native scheme", () => {
    const dark = declarationsFor(readCss(), ':root[data-theme="dark"]');
    assert.ok(dark.includes("color-scheme: dark"), "Dark should enable native dark controls");
    assert.ok(dark.includes("--color-bg: #141414"), "Dark ground should be near-black");
    assert.ok(dark.includes("--color-ink: #e8e6e1"), "Dark body ink should be warm off-white");
    assert.ok(dark.includes("--color-ink-soft:"), "Dark soft ink should be set");
    assert.ok(dark.includes("--color-ink-muted:"), "Dark muted ink should be set");
  });

  test("page, drawer and controls consume the tokens", () => {
    const css = readCss();

    assert.ok(
      declarationsFor(css, "body").includes("background: var(--color-bg)"),
      "Page ground should use the token"
    );
    assert.ok(
      declarationsFor(css, "body").includes("color: var(--color-ink)"),
      "Body text should use the token"
    );
    assert.ok(
      declarationsFor(css, ".sidebar").includes("background: var(--color-surface)"),
      "Mobile drawer should use the surface token"
    );
    assert.ok(
      declarationsFor(css, ".theme-toggle").includes("color: var(--color-ink-soft)"),
      "Toggle should use the soft ink token"
    );
  });

  test("the toggle has a keyboard focus ring", () => {
    const focus = declarationsFor(readCss(), ".theme-toggle:focus-visible");
    assert.ok(focus.includes("outline: 2px solid currentColor"), "Focus should be visible");
  });
});
