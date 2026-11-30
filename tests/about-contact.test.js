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

describe("About page (Sobre mí)", () => {
  test("renders within the base layout with sidebar and content area", () => {
    const html = readHtml("sobre-mi/index.html");
    assert.ok(html.includes('<nav class="sidebar"'), "About page should have sidebar from base layout");
    assert.ok(html.includes('<main class="content-area"'), "About page should have content area from base layout");
  });

  test("uses the entry template structure with title, body, and images", () => {
    const html = readHtml("sobre-mi/index.html");
    assert.ok(html.includes('<article class="entry"'), "About page should use article.entry from entry template");
    assert.ok(html.includes('<h1 class="entry-title">'), "About page should have entry-title h1");
    assert.ok(html.includes('<div class="entry-body"'), "About page should have entry-body wrapper");
  });

  test("displays the title 'Sobre mí'", () => {
    const html = readHtml("sobre-mi/index.html");
    assert.ok(html.includes("Sobre mí"), "About page should display the title");
  });

  test("renders markdown body content correctly", () => {
    const html = readHtml("sobre-mi/index.html");
    assert.ok(html.includes("Adriana Flores Suárez"), "About page should contain body content");
    assert.ok(html.includes("curadora"), "About page should contain body text");
  });

  test("does not render images section when images array is empty", () => {
    const html = readHtml("sobre-mi/index.html");
    assert.ok(!html.includes("entry-images"), "About page with empty images should not have images section");
  });

  test("content order is title → body within entry", () => {
    const html = readHtml("sobre-mi/index.html");
    const contentArea = extractBetween(html, '<main class="content-area">', "</main>");
    const titleIdx = contentArea.indexOf("entry-title");
    const bodyIdx = contentArea.indexOf("entry-body");
    assert.ok(titleIdx !== -1, "Should have title");
    assert.ok(bodyIdx !== -1, "Should have body");
    assert.ok(titleIdx < bodyIdx, "Title should come before body");
  });
});

describe("About page sidebar active state", () => {
  test("sidebar highlights Sobre mí link as active", () => {
    const html = readHtml("sobre-mi/index.html");
    const sidebarMatch = html.match(/<nav class="sidebar"[^>]*>[\s\S]*?<\/nav>/);
    assert.ok(sidebarMatch, "Should have a sidebar");
    const sidebar = sidebarMatch[0];
    assert.ok(
      sidebar.match(/href="\/sobre-mi\/"[^>]*class="[^"]*active[^"]*"/),
      "Sidebar should highlight the Sobre mí link"
    );
  });

  test("only one sidebar link is active on About page", () => {
    const html = readHtml("sobre-mi/index.html");
    const sidebarMatch = html.match(/<nav class="sidebar"[^>]*>[\s\S]*?<\/nav>/);
    const sidebar = sidebarMatch[0];
    const activeMatches = sidebar.match(/class="[^"]*active[^"]*"/g) || [];
    assert.strictEqual(activeMatches.length, 1, "Only one sidebar link should be active on About page");
  });
});

describe("Contact page (Contacto)", () => {
  test("renders within the base layout with sidebar and content area", () => {
    const html = readHtml("contacto/index.html");
    assert.ok(html.includes('<nav class="sidebar"'), "Contact page should have sidebar from base layout");
    assert.ok(html.includes('<main class="content-area"'), "Contact page should have content area from base layout");
  });

  test("uses the entry template structure with title, body, and images", () => {
    const html = readHtml("contacto/index.html");
    assert.ok(html.includes('<article class="entry"'), "Contact page should use article.entry from entry template");
    assert.ok(html.includes('<h1 class="entry-title">'), "Contact page should have entry-title h1");
    assert.ok(html.includes('<div class="entry-body"'), "Contact page should have entry-body wrapper");
  });

  test("displays the title 'Contacto'", () => {
    const html = readHtml("contacto/index.html");
    assert.ok(html.includes("Contacto"), "Contact page should display the title");
  });

  test("renders markdown body content correctly", () => {
    const html = readHtml("contacto/index.html");
    assert.ok(html.includes("adfloressuarez@gmail.com"), "Contact page should contain email from body");
    assert.ok(html.includes("mailto:"), "Contact page should have a mailto link");
  });

  test("does not render images section when images array is empty", () => {
    const html = readHtml("contacto/index.html");
    assert.ok(!html.includes("entry-images"), "Contact page with empty images should not have images section");
  });

  test("content order is title → body within entry", () => {
    const html = readHtml("contacto/index.html");
    const contentArea = extractBetween(html, '<main class="content-area">', "</main>");
    const titleIdx = contentArea.indexOf("entry-title");
    const bodyIdx = contentArea.indexOf("entry-body");
    assert.ok(titleIdx !== -1, "Should have title");
    assert.ok(bodyIdx !== -1, "Should have body");
    assert.ok(titleIdx < bodyIdx, "Title should come before body");
  });
});

describe("Contact page sidebar active state", () => {
  test("sidebar highlights Contacto link as active", () => {
    const html = readHtml("contacto/index.html");
    const sidebarMatch = html.match(/<nav class="sidebar"[^>]*>[\s\S]*?<\/nav>/);
    assert.ok(sidebarMatch, "Should have a sidebar");
    const sidebar = sidebarMatch[0];
    assert.ok(
      sidebar.match(/href="\/contacto\/"[^>]*class="[^"]*active[^"]*"/),
      "Sidebar should highlight the Contacto link"
    );
  });

  test("only one sidebar link is active on Contact page", () => {
    const html = readHtml("contacto/index.html");
    const sidebarMatch = html.match(/<nav class="sidebar"[^>]*>[\s\S]*?<\/nav>/);
    const sidebar = sidebarMatch[0];
    const activeMatches = sidebar.match(/class="[^"]*active[^"]*"/g) || [];
    assert.strictEqual(activeMatches.length, 1, "Only one sidebar link should be active on Contact page");
  });
});

describe("About and Contact pages build", () => {
  test("site builds without errors and both pages exist", () => {
    assert.ok(fs.existsSync(path.join(siteDir, "sobre-mi", "index.html")), "sobre-mi/index.html should exist");
    assert.ok(fs.existsSync(path.join(siteDir, "contacto", "index.html")), "contacto/index.html should exist");
  });
});
