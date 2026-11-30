const { test, describe } = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const { siteDir, readHtml, extractBetween, readCss } = require("./helpers");

describe("Home page", () => {
  test("renders with Adriana Flores in content area", () => {
    const html = readHtml("index.html");
    assert.ok(html.includes("Adriana Flores"), "Home page should contain Adriana Flores");
  });

  test("places the site title at the bottom-right on desktop", () => {
    const css = readCss();
    const rule = css.match(/@media \(min-width: 769px\) \{[\s\S]*?\.content-area:has\(> \.site-title\)\s*\{([^}]*)\}/);
    assert.ok(rule, "Desktop homepage should lay out the site title in a flex container");
    assert.ok(/justify-content:\s*flex-end/.test(rule[1]), "Title should sit on the right");
    assert.ok(/align-items:\s*flex-end/.test(rule[1]), "Title should sit at the bottom");

    const alignRule = css.match(
      /@media \(min-width: 769px\) \{[\s\S]*?\.content-area > \.site-title\s*\{([^}]*)\}/
    );
    assert.ok(alignRule, "Desktop homepage should right-align the wrapped title lines");
    assert.ok(/text-align:\s*right/.test(alignRule[1]), "Title lines should hug the right edge");
  });

  test("uses base layout structure", () => {
    const html = readHtml("index.html");
    assert.ok(html.includes('<nav class="sidebar"'), "Home page should have sidebar");
    assert.ok(html.includes('<main class="content-area"'), "Home page should have content area");
    assert.ok(html.includes('<header class="top-bar"'), "Home page should have top bar");
  });

  test("content area shows only Adriana Flores on home page", () => {
    const html = readHtml("index.html");
    const contentArea = extractBetween(
      html,
      '<main class="content-area">',
      "</main>"
    );
    const trimmed = contentArea.trim();
    assert.ok(trimmed.includes("Adriana Flores"), "Content area should contain Adriana Flores");
    // Should not have list sections from old template
    assert.ok(!contentArea.includes("<h2>"), "Content area should not have h2 headings");
    assert.ok(!contentArea.includes("Proyectos"), "Content area should not contain section titles");
  });
});

describe("Top bar", () => {
  test("has no Home link", () => {
    const html = readHtml("index.html");
    const topBar = extractBetween(html, '<header class="top-bar">', "</header>");
    assert.ok(!topBar.includes("Home"), "Top bar should not have a Home link");
  });

  test("has Sobre mí link at top-right", () => {
    const html = readHtml("index.html");
    const topBar = extractBetween(html, '<header class="top-bar">', "</header>");
    assert.ok(topBar.includes('href="/sobre-mi/"'), "Top bar should have Sobre mí link");
    assert.ok(topBar.includes("Sobre mí"), "Top bar should have Sobre mí text");
  });

  test("omits the wordmark on the homepage", () => {
    for (const file of ["index.html", "en/index.html"]) {
      const topBar = extractBetween(readHtml(file), '<header class="top-bar">', "</header>");
      assert.ok(!topBar.includes('class="wordmark"'), `${file} top bar should not repeat the site title`);
    }
  });

  test("shows the wordmark on interior pages", () => {
    const esTopBar = extractBetween(readHtml("sobre-mi/index.html"), '<header class="top-bar">', "</header>");
    assert.ok(esTopBar.includes('class="wordmark"'), "Interior pages should show the wordmark");
    assert.ok(esTopBar.includes('href="/"'), "Spanish wordmark should link home");

    const enTopBar = extractBetween(readHtml("en/about/index.html"), '<header class="top-bar">', "</header>");
    assert.ok(enTopBar.includes('class="wordmark"'), "English interior pages should show the wordmark");
    assert.ok(enTopBar.includes('href="/en/"'), "English wordmark should link to the English home");
  });
});

describe("Sidebar", () => {
  test("displays Proyectos Curatoriales label", () => {
    const html = readHtml("index.html");
    assert.ok(html.includes("Proyectos Curatoriales"), "Sidebar should have Proyectos Curatoriales");
  });

  test("displays project entries without bullets or numbers", () => {
    const html = readHtml("index.html");
    // Should have a list but no ordered list (ol)
    assert.ok(html.includes('<ul class="sidebar-entries"'), "Should have sidebar entries list");
    assert.ok(!html.includes('<ol'), "Should not have ordered list");
    // Check CSS removes bullets
    const css = readCss();
    assert.ok(css.includes("list-style: none"), "CSS should remove list bullets");
  });

  test("displays links to Textos, Conferencias y talleres, Prensa, Contacto", () => {
    const html = readHtml("index.html");
    assert.ok(html.includes("Textos"), "Sidebar should have Textos link");
    assert.ok(html.includes("Conferencias y talleres"), "Sidebar should have Conferencias y talleres link");
    assert.ok(html.includes("Prensa"), "Sidebar should have Prensa link");
    assert.ok(html.includes("Contacto"), "Sidebar should have Contacto link");
  });

  test("entries are ordered reverse chronologically (newest first)", () => {
    const html = readHtml("index.html");
    const sidebarEntries = extractBetween(html, '<ul class="sidebar-entries">', "</ul>");
    
    // Extract all entry titles in order
    const titleMatches = [...sidebarEntries.matchAll(/<li><a[^>]*>([^<]+)<\/a><\/li>/g)];
    const titles = titleMatches.map(m => m[1]);
    
    // Y la tierra se levanta (2027) should come before Corteza líquida (2025)
    const idxTierra = titles.findIndex(t => t.includes("Y la tierra se levanta"));
    const idxCorteza = titles.findIndex(t => t.includes("Corteza líquida"));
    const idxSangre = titles.findIndex(t => t.includes("Sangre y Savia"));
    
    assert.ok(idxTierra !== -1, "Should have Y la tierra se levanta");
    assert.ok(idxCorteza !== -1, "Should have Corteza líquida");
    assert.ok(idxSangre !== -1, "Should have Sangre y Savia");
    
    assert.ok(idxTierra < idxCorteza, "2027 project should come before 2025 project");
    assert.ok(idxCorteza < idxSangre, "2025 project should come before 2023 project");
  });
});

describe("Active page highlighting", () => {
  test("Sobre mí link is active on sobre-mi page", () => {
    const html = readHtml("sobre-mi/index.html");
    const sobreMiLinkMatch = html.match(/<a[^>]*href="\/sobre-mi\/"[^>]*class="[^"]*active[^"]*"[^>]*>/);
    assert.ok(sobreMiLinkMatch, "Sobre mí link should have active class on sobre-mi page");
  });
});

describe("CSS and layout", () => {
  test("CSS file exists and is linked", () => {
    const html = readHtml("index.html");
    assert.ok(html.includes('href="/assets/style.css"'), "Should link to CSS file");
    
    const cssPath = path.join(siteDir, "assets", "style.css");
    assert.ok(fs.existsSync(cssPath), "CSS file should exist");
  });

  test("CSS has two-column flex layout", () => {
    const css = readCss();
    assert.ok(css.includes("display: flex"), "CSS should use flexbox");
  });

  test("Sidebar is sticky for independent scrolling", () => {
    const css = readCss();
    assert.ok(css.includes("position: sticky"), "Sidebar should be sticky");
  });

  test("Sidebar has independent scroll", () => {
    const css = readCss();
    assert.ok(css.includes("overflow-y: auto") || css.includes("overflow-y: scroll"), 
      "Sidebar should have overflow-y for independent scrolling");
  });
});

describe("Cursor-reactive text shadow", () => {
  test("ships and links the shadow script", () => {
    const html = readHtml("index.html");
    assert.ok(html.includes('src="/assets/shadow.js"'), "Should load shadow.js");
    assert.ok(
      fs.existsSync(path.join(siteDir, "assets", "shadow.js")),
      "shadow.js should be copied into the build"
    );
  });

  test("drives the offsets and blur from custom properties", () => {
    const css = readCss();
    assert.ok(
      /text-shadow:\s*var\(--shadow-x,\s*0px\)\s*var\(--shadow-y,\s*0px\)\s*var\(--shadow-blur,\s*11px\)/.test(css),
      "Text shadow should read the animated offsets and blur, defaulting to 11px"
    );
    assert.ok(
      /drop-shadow\(\s*var\(--shadow-x,\s*0px\)\s*var\(--shadow-y,\s*0px\)\s*var\(--shadow-blur,\s*11px\)/.test(css),
      "The toggle icon should track the same offsets and blur"
    );
  });
});

describe("Build", () => {
  test("site builds without errors", () => {
    // If we got here, the build succeeded (tests run after build)
    assert.ok(fs.existsSync(siteDir), "_site directory should exist");
    assert.ok(fs.existsSync(path.join(siteDir, "index.html")), "index.html should exist");
  });
});
