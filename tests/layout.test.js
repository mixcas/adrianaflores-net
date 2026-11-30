const { test, describe } = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");

const siteDir = path.join(__dirname, "..", "_site");

function readHtml(filePath) {
  return fs.readFileSync(path.join(siteDir, filePath), "utf-8");
}

function extractBetween(html, startTag, endTag) {
  const startIdx = html.indexOf(startTag);
  if (startIdx === -1) return "";
  const endIdx = html.indexOf(endTag, startIdx + startTag.length);
  if (endIdx === -1) return "";
  return html.substring(startIdx + startTag.length, endIdx);
}

describe("Home page", () => {
  test("renders with ADRIANA FLORES in content area", () => {
    const html = readHtml("index.html");
    assert.ok(html.includes("ADRIANA FLORES"), "Home page should contain ADRIANA FLORES");
  });

  test("uses base layout structure", () => {
    const html = readHtml("index.html");
    assert.ok(html.includes('<nav class="sidebar"'), "Home page should have sidebar");
    assert.ok(html.includes('<main class="content-area"'), "Home page should have content area");
    assert.ok(html.includes('<header class="top-bar"'), "Home page should have top bar");
  });

  test("content area shows only ADRIANA FLORES on home page", () => {
    const html = readHtml("index.html");
    const contentArea = extractBetween(
      html,
      '<main class="content-area">',
      "</main>"
    );
    const trimmed = contentArea.trim();
    assert.ok(trimmed.includes("ADRIANA FLORES"), "Content area should contain ADRIANA FLORES");
    // Should not have list sections from old template
    assert.ok(!contentArea.includes("<h2>"), "Content area should not have h2 headings");
    assert.ok(!contentArea.includes("Proyectos"), "Content area should not contain section titles");
  });
});

describe("Top bar", () => {
  test("has Home link at top-left", () => {
    const html = readHtml("index.html");
    const topBar = extractBetween(html, '<header class="top-bar">', "</header>");
    assert.ok(topBar.includes('href="/"'), "Top bar should have Home link");
    assert.ok(topBar.includes("Home"), "Top bar should have Home text");
  });

  test("has Sobre mí link at top-right", () => {
    const html = readHtml("index.html");
    const topBar = extractBetween(html, '<header class="top-bar">', "</header>");
    assert.ok(topBar.includes('href="/sobre-mi/"'), "Top bar should have Sobre mí link");
    assert.ok(topBar.includes("Sobre mí"), "Top bar should have Sobre mí text");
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
    const css = fs.readFileSync(path.join(siteDir, "assets", "style.css"), "utf-8");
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
  test("Home link is active on home page", () => {
    const html = readHtml("index.html");
    // Home link should have active class when on home page
    const homeLinkMatch = html.match(/<a[^>]*href="\/"[^>]*class="[^"]*active[^"]*"[^>]*>/);
    assert.ok(homeLinkMatch, "Home link should have active class on home page");
  });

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
    const css = fs.readFileSync(path.join(siteDir, "assets", "style.css"), "utf-8");
    assert.ok(css.includes("display: flex"), "CSS should use flexbox");
  });

  test("Sidebar is sticky for independent scrolling", () => {
    const css = fs.readFileSync(path.join(siteDir, "assets", "style.css"), "utf-8");
    assert.ok(css.includes("position: sticky"), "Sidebar should be sticky");
  });

  test("Sidebar has independent scroll", () => {
    const css = fs.readFileSync(path.join(siteDir, "assets", "style.css"), "utf-8");
    assert.ok(css.includes("overflow-y: auto") || css.includes("overflow-y: scroll"), 
      "Sidebar should have overflow-y for independent scrolling");
  });
});

describe("Build", () => {
  test("site builds without errors", () => {
    // If we got here, the build succeeded (tests run after build)
    assert.ok(fs.existsSync(siteDir), "_site directory should exist");
    assert.ok(fs.existsSync(path.join(siteDir, "index.html")), "index.html should exist");
  });
});
