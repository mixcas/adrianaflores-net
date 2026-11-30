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

describe("Entry page structure", () => {
  test("entry page uses base layout with sidebar and content area", () => {
    const html = readHtml("proyectos/corteza-liquida/index.html");
    assert.ok(html.includes('<nav class="sidebar"'), "Entry page should have sidebar from base layout");
    assert.ok(html.includes('<main class="content-area"'), "Entry page should have content area from base layout");
  });

  test("entry page displays title in an h1", () => {
    const html = readHtml("proyectos/corteza-liquida/index.html");
    assert.ok(html.includes('<h1 class="entry-title">'), "Entry page should have an h1 with entry-title class");
    assert.ok(html.includes("Corteza líquida"), "Entry page should display the title");
  });

  test("entry page displays body content rendered from markdown", () => {
    const html = readHtml("proyectos/corteza-liquida/index.html");
    assert.ok(html.includes("LaNao"), "Entry page should contain the body content");
    assert.ok(html.includes("Mexico City"), "Entry page should contain location from body");
  });

  test("entry page has entry semantic structure", () => {
    const html = readHtml("proyectos/corteza-liquida/index.html");
    assert.ok(html.includes('<article class="entry"'), "Entry page should use article.entry for structure");
    assert.ok(html.includes('<div class="entry-body"'), "Entry should have entry-body wrapper");
  });
});

describe("Entry page content order", () => {
  test("title comes before body, body before images, images before external link", () => {
    // Test with azul-quantum which has body + external link
    const html = readHtml("textos/azul-quantum/index.html");
    const entryContent = extractBetween(html, '<main class="content-area">', "</main>");

    const titleIdx = entryContent.indexOf("entry-title");
    const bodyIdx = entryContent.indexOf("entry-body");
    const externalIdx = entryContent.indexOf("entry-external-link");

    assert.ok(titleIdx !== -1, "Should have title");
    assert.ok(bodyIdx !== -1, "Should have body");
    assert.ok(externalIdx !== -1, "Should have external link");

    assert.ok(titleIdx < bodyIdx, "Title should come before body");
    assert.ok(bodyIdx < externalIdx, "Body should come before external link");
  });

  test("for entry with images: title → body → images order", () => {
    const html = readHtml("proyectos/penumbra/index.html");
    const entryContent = extractBetween(html, '<main class="content-area">', "</main>");

    const titleIdx = entryContent.indexOf("entry-title");
    const bodyIdx = entryContent.indexOf("entry-body");
    const imagesIdx = entryContent.indexOf("entry-images");

    assert.ok(titleIdx !== -1, "Should have title");
    assert.ok(bodyIdx !== -1, "Should have body");
    assert.ok(imagesIdx !== -1, "Should have images section");

    assert.ok(titleIdx < bodyIdx, "Title should come before body");
    assert.ok(bodyIdx < imagesIdx, "Body should come before images");
  });
});

describe("Entry page with images", () => {
  test("entry page with images renders img tags", () => {
    const html = readHtml("proyectos/penumbra/index.html");
    assert.ok(html.includes('<img src="/uploads/penumbra-1.jpg"'), "Should render first image");
    assert.ok(html.includes('<img src="/uploads/penumbra-2.jpg"'), "Should render second image");
  });

  test("images are wrapped in entry-images container", () => {
    const html = readHtml("proyectos/penumbra/index.html");
    assert.ok(html.includes('<div class="entry-images"'), "Should have entry-images wrapper");
    assert.ok(html.includes('<figure class="entry-image"'), "Each image should be in a figure");
  });

  test("entry without images does not render images section", () => {
    const html = readHtml("proyectos/corteza-liquida/index.html");
    assert.ok(!html.includes("entry-images"), "Entry without images should not have images section");
  });
});

describe("Entry page with external URL", () => {
  test("entry page with externalUrl shows external link", () => {
    const html = readHtml("textos/azul-quantum/index.html");
    assert.ok(html.includes('<div class="entry-external-link"'), "Should have external link wrapper");
    assert.ok(html.includes('href="https://www.artsy.net'), "Should link to the external URL");
    assert.ok(html.includes('target="_blank"'), "External link should open in new tab");
    assert.ok(html.includes('rel="noopener noreferrer"'), "External link should have rel for security");
  });

  test("external link appears after images and body", () => {
    const html = readHtml("textos/azul-quantum/index.html");
    const entryContent = extractBetween(html, '<main class="content-area">', "</main>");

    const bodyIdx = entryContent.indexOf("entry-body");
    const externalIdx = entryContent.indexOf("entry-external-link");

    assert.ok(bodyIdx < externalIdx, "External link should come after body");
  });

  test("entry without externalUrl does not render external link", () => {
    const html = readHtml("proyectos/corteza-liquida/index.html");
    assert.ok(!html.includes("entry-external-link"), "Entry without externalUrl should not have external link");
  });
});

describe("Sidebar active state for entry pages", () => {
  test("sidebar highlights the current project entry", () => {
    const html = readHtml("proyectos/corteza-liquida/index.html");
    const sidebarMatch = html.match(/<nav class="sidebar"[^>]*>[\s\S]*?<\/nav>/);
    assert.ok(sidebarMatch, "Should have a sidebar");
    const sidebar = sidebarMatch[0];
    assert.ok(
      sidebar.includes('href="/proyectos/corteza-liquida/"') &&
      sidebar.match(/href="\/proyectos\/corteza-liquida\/"[^>]*class="[^"]*active[^"]*"/),
      "Sidebar should highlight the current entry"
    );
  });

  test("other sidebar entries are not active", () => {
    const html = readHtml("proyectos/corteza-liquida/index.html");
    const sidebarMatch = html.match(/<nav class="sidebar"[^>]*>[\s\S]*?<\/nav>/);
    const sidebar = sidebarMatch[0];

    // Count active links - should only be 1 (the current entry)
    const activeMatches = sidebar.match(/class="[^"]*active[^"]*"/g) || [];
    assert.strictEqual(activeMatches.length, 1, "Only one sidebar link should be active");
  });
});

describe("Entry page title in browser tab", () => {
  test("entry page title appears in browser tab title", () => {
    const html = readHtml("proyectos/corteza-liquida/index.html");
    assert.ok(html.includes("<title>Corteza líquida — Adriana Flores</title>"), "Browser tab should show entry title");
  });
});

describe("Entry content partial is reusable", () => {
  test("entry-content.njk partial exists", () => {
    const partialPath = path.join(__dirname, "..", "content", "_includes", "entry-content.njk");
    assert.ok(fs.existsSync(partialPath), "entry-content.njk partial should exist for reuse in category pages");
  });
});

describe("Entry CSS structure", () => {
  test("images stack vertically using flexbox column", () => {
    const css = fs.readFileSync(path.join(siteDir, "assets", "style.css"), "utf-8");
    assert.ok(css.includes(".entry-images"), "CSS should have entry-images styles");
    assert.ok(css.includes("flex-direction: column"), "Images should stack vertically");
  });

  test("entry images are responsive", () => {
    const css = fs.readFileSync(path.join(siteDir, "assets", "style.css"), "utf-8");
    assert.ok(css.includes("max-width: 100%"), "Images should be responsive");
  });
});
