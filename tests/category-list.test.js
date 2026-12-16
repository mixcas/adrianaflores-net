const { test, describe } = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const { siteDir, readHtml, extractBetween } = require("./helpers");

describe("Textos category page", () => {
  test("renders with base layout (sidebar + content area)", () => {
    const html = readHtml("textos/index.html");
    assert.ok(html.includes('<nav class="sidebar"'), "Textos page should have sidebar");
    assert.ok(html.includes('<main class="content-area"'), "Textos page should have content area");
  });

  test("displays all textos entries fully rendered", () => {
    const html = readHtml("textos/index.html");
    // Should contain all 8 textos entries
    assert.ok(html.includes("Atravesar el horizonte de un llano sin bordes"), "Should have 2027 text");
    assert.ok(html.includes("Diffuse Visions"), "Should have 2026 text");
    assert.ok(html.includes("Undersea Horizon"), "Should have 2026 text");
    assert.ok(html.includes("Sostener el fuego"), "Should have 2025 text");
    assert.ok(html.includes("Transitar el duelo en colectivo"), "Should have 2024 text");
    assert.ok(html.includes("Azul Quantum"), "Should have 2023 text");
    assert.ok(html.includes("La tiranía de la originalidad"), "Should have 2023 text");
    assert.ok(html.includes("Rozar con la punta de los dedos"), "Should have 2023 text");
  });

  test("each entry uses entry-content.njk partial (has article.entry structure)", () => {
    const html = readHtml("textos/index.html");
    // Count how many article.entry elements exist
    const entryMatches = html.match(/<article class="entry">/g) || [];
    assert.ok(entryMatches.length >= 8, "Should have at least 8 article.entry elements (one per texto)");
  });

  test("entries show title, body, images (if any), external link (if any)", () => {
    const html = readHtml("textos/index.html");
    // Azul Quantum has externalUrl
    assert.ok(html.includes("Azul Quantum"), "Should have Azul Quantum title");
    assert.ok(html.includes('href="https://guadalajara90210.com'), "Should have external link for Azul Quantum");
    assert.ok(html.includes('target="_blank"'), "External link should open in new tab");
    
    // Atravesar el horizonte has no externalUrl
    assert.ok(html.includes("Atravesar el horizonte"), "Should have 2027 text title");
  });

  test("entry titles link to the full entry", () => {
    const html = readHtml("textos/index.html");
    assert.ok(
      html.includes('<h2 class="entry-title"><a href="/textos/azul-quantum/">Azul Quantum.</a></h2>'),
      "Category listing titles should link to their entry page"
    );
  });

  test("entries are ordered reverse chronologically (newest first)", () => {
    const html = readHtml("textos/index.html");
    const contentArea = extractBetween(html, '<main class="content-area">', "</main>");
    
    // Extract all entry titles in order. Draft entries append a draft-label
    // span inside the heading, so allow for that before the closing tag.
    const titleMatches = [
      ...contentArea.matchAll(
        /<h2 class="entry-title">(?:<a[^>]*>)?([^<]+)(?:<\/a>)?(?: <span class="draft-label">[^<]*<\/span>)?<\/h2>/g
      ),
    ];
    const titles = titleMatches.map(m => m[1]);
    
    // Find indices of specific entries
    const idx2027 = titles.findIndex(t => t.includes("Atravesar el horizonte"));
    const idx2026 = titles.findIndex(t => t.includes("Diffuse Visions"));
    const idx2025 = titles.findIndex(t => t.includes("Sostener el fuego"));
    const idx2023 = titles.findIndex(t => t.includes("Azul Quantum"));
    
    assert.ok(idx2027 !== -1, "Should have 2027 entry");
    assert.ok(idx2026 !== -1, "Should have 2026 entry");
    assert.ok(idx2025 !== -1, "Should have 2025 entry");
    assert.ok(idx2023 !== -1, "Should have 2023 entry");
    
    assert.ok(idx2027 < idx2026, "2027 should come before 2026");
    assert.ok(idx2026 < idx2025, "2026 should come before 2025");
    assert.ok(idx2025 < idx2023, "2025 should come before 2023");
  });

  test("sidebar highlights Textos as active", () => {
    const html = readHtml("textos/index.html");
    const sidebarMatch = html.match(/<nav class="sidebar"[^>]*>[\s\S]*?<\/nav>/);
    assert.ok(sidebarMatch, "Should have sidebar");
    const sidebar = sidebarMatch[0];
    
    assert.ok(
      sidebar.includes('href="/textos/"') && sidebar.match(/href="\/textos\/"[^>]*class="[^"]*active[^"]*"/),
      "Sidebar should have Textos link with active class"
    );
  });
});

describe("Conferencias y talleres category page", () => {
  test("renders with base layout (sidebar + content area)", () => {
    const html = readHtml("conferencias-talleres/index.html");
    assert.ok(html.includes('<nav class="sidebar"'), "Conferencias page should have sidebar");
    assert.ok(html.includes('<main class="content-area"'), "Conferencias page should have content area");
  });

  test("displays all conferencias entries fully rendered", () => {
    const html = readHtml("conferencias-talleres/index.html");
    // Should contain all 8 conferencias entries
    assert.ok(html.includes("Artist Portfolio Review"), "Should have 2026 talk");
    assert.ok(html.includes("Geopolitics from the collapse"), "Should have 2026 talk");
    assert.ok(html.includes("Tiempo suspendido"), "Should have 2026 talk");
    assert.ok(html.includes("Trasladar y Traducir"), "Should have 2026 talk");
    assert.ok(html.includes("About Lava"), "Should have 2025 talk");
    assert.ok(html.includes("Artist Mentorship"), "Should have 2024 talk");
    assert.ok(html.includes("Imaginar juntes"), "Should have 2023 talk");
  });

  test("each entry uses entry-content.njk partial", () => {
    const html = readHtml("conferencias-talleres/index.html");
    const entryMatches = html.match(/<article class="entry">/g) || [];
    assert.ok(entryMatches.length >= 8, "Should have at least 8 article.entry elements");
  });

  test("entries are ordered reverse chronologically", () => {
    const html = readHtml("conferencias-talleres/index.html");
    const contentArea = extractBetween(html, '<main class="content-area">', "</main>");
    
    const titleMatches = [...contentArea.matchAll(/<h2 class="entry-title">(?:<a[^>]*>)?([^<]+)(?:<\/a>)?<\/h2>/g)];
    const titles = titleMatches.map(m => m[1]);
    
    const idx2026 = titles.findIndex(t => t.includes("Artist Portfolio Review"));
    const idx2025 = titles.findIndex(t => t.includes("About Lava"));
    const idx2023 = titles.findIndex(t => t.includes("Imaginar juntes"));
    
    assert.ok(idx2026 !== -1, "Should have 2026 entry");
    assert.ok(idx2025 !== -1, "Should have 2025 entry");
    assert.ok(idx2023 !== -1, "Should have 2023 entry");
    
    assert.ok(idx2026 < idx2025, "2026 should come before 2025");
    assert.ok(idx2025 < idx2023, "2025 should come before 2023");
  });

  test("sidebar highlights Conferencias y talleres as active", () => {
    const html = readHtml("conferencias-talleres/index.html");
    const sidebarMatch = html.match(/<nav class="sidebar"[^>]*>[\s\S]*?<\/nav>/);
    const sidebar = sidebarMatch[0];
    
    assert.ok(
      sidebar.includes('href="/conferencias-talleres/') && 
      sidebar.match(/href="\/conferencias-talleres\/"[^>]*class="[^"]*active[^"]*"/),
      "Sidebar should have Conferencias link with active class"
    );
  });
});

describe("Prensa category page", () => {
  test("renders with base layout even when empty", () => {
    const html = readHtml("prensa/index.html");
    assert.ok(html.includes('<nav class="sidebar"'), "Prensa page should have sidebar");
    assert.ok(html.includes('<main class="content-area"'), "Prensa page should have content area");
  });

  test("sidebar highlights Prensa as active", () => {
    const html = readHtml("prensa/index.html");
    const sidebarMatch = html.match(/<nav class="sidebar"[^>]*>[\s\S]*?<\/nav>/);
    const sidebar = sidebarMatch[0];
    
    assert.ok(
      sidebar.includes('href="/prensa/"') && 
      sidebar.match(/href="\/prensa\/"[^>]*class="[^"]*active[^"]*"/),
      "Sidebar should have Prensa link with active class"
    );
  });
});

describe("Category heading hierarchy", () => {
  const pages = [
    "proyectos/index.html",
    "textos/index.html",
    "conferencias-talleres/index.html",
    "prensa/index.html",
    "en/projects/index.html",
    "en/writings/index.html",
    "en/talks-workshops/index.html",
    "en/press/index.html",
  ];

  for (const page of pages) {
    test(`${page} has one page h1 and h2 entry titles`, () => {
      const contentArea = extractBetween(readHtml(page), '<main class="content-area">', "</main>");
      const h1s = contentArea.match(/<h1\b/g) || [];
      assert.strictEqual(h1s.length, 1, `${page} should have exactly one h1 in the content area`);
      assert.ok(contentArea.includes('<h1 class="page-title">'), `${page} should use the page title as its h1`);

      if (contentArea.includes("entry-title")) {
        assert.ok(contentArea.includes('<h2 class="entry-title">'), `${page} should render entry titles as h2`);
        assert.ok(!contentArea.includes('<h1 class="entry-title">'), `${page} should not render entry titles as h1`);
      }
    });
  }
});

describe("Category pages build", () => {
  test("all category pages build without errors", () => {
    assert.ok(fs.existsSync(path.join(siteDir, "textos", "index.html")), "Textos page should exist");
    assert.ok(fs.existsSync(path.join(siteDir, "conferencias-talleres", "index.html")), "Conferencias page should exist");
    assert.ok(fs.existsSync(path.join(siteDir, "prensa", "index.html")), "Prensa page should exist");
    assert.ok(fs.existsSync(path.join(siteDir, "proyectos", "index.html")), "Proyectos page should exist");
  });
});
