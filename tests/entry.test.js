const { test, describe } = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const { siteDir, readHtml, extractBetween, readCss, declarationsFor } = require("./helpers");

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
    assert.ok(html.includes("Sonia Bandura"), "Entry page should contain the body content");
    assert.ok(html.includes("Ciudad de México"), "Entry page should contain the venue and dates");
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
    const html = readHtml("proyectos/visiones-difusas/index.html");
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

describe("Entry page title", () => {
  test("detail page title is not a link to itself", () => {
    const html = readHtml("textos/azul-quantum/index.html");
    assert.ok(
      html.includes('<h1 class="entry-title">Azul Quantum.</h1>'),
      "Entry page title should stay plain text"
    );
  });
});

describe("Entry page with images", () => {
  test("entry page with images renders img tags", () => {
    const html = readHtml("proyectos/visiones-difusas/index.html");
    assert.ok(html.includes('<img src="/uploads/_21A8201.jpg"'), "Should render first image");
    assert.ok(html.includes('<img src="/uploads/Visiones difusas/_21A8216.jpg"'), "Should render second image");
  });

  test("images are wrapped in entry-images container", () => {
    const html = readHtml("proyectos/visiones-difusas/index.html");
    assert.ok(html.includes('<div class="entry-images"'), "Should have entry-images wrapper");
    assert.ok(html.includes('<figure class="entry-image"'), "Each image should be in a figure");
  });

  test("entry without images does not render images section", () => {
    const html = readHtml("proyectos/y-la-tierra-se-levanta/index.html");
    assert.ok(!html.includes("entry-images"), "Entry without images should not have images section");
  });
});

describe("Inline body images", () => {
  test("standalone markdown image renders as a figure, not inside a paragraph", () => {
    const html = readHtml("en/writings/diffuse-visions/index.html");
    const body = extractBetween(html, '<div class="entry-body">', "</div>");
    assert.ok(
      /<figure[^>]*>\s*<img src="\/uploads\/Captura/.test(body),
      "Standalone markdown image should be wrapped in a figure inside the entry body"
    );
    assert.ok(
      !/<p[^>]*>\s*<img/.test(body),
      "Standalone markdown image should not stay inside a prose paragraph"
    );
  });
});

describe("Entry page with video", () => {
  test("video shortcode renders a controlled video with a poster", () => {
    const html = readHtml("proyectos/mineralia-indisciplinada/index.html");
    assert.ok(html.includes('<figure class="entry-video">'), "Should render the video figure");
    assert.ok(html.includes("<video controls playsinline"), "Should render a controlled video");
    assert.ok(
      html.includes('preload="metadata"'),
      "Video should not preload the whole file"
    );
    assert.ok(
      html.includes('poster="/uploads/proyectos/mineralia-indisciplinada/'),
      "Video should use its poster image"
    );
    assert.ok(
      html.includes('src="/uploads/proyectos/mineralia-indisciplinada/Reel_chopo_audio.mp4"'),
      "Video should point at its source file"
    );
    assert.ok(!/<video[^>]*autoplay/.test(html), "Mineralia's video should not autoplay");
  });

  test("video flags turn on autoplay, loop and muted", () => {
    const html = readHtml("proyectos/y-las-entranas-gritaron/index.html");
    assert.ok(
      /<video[^>]*autoplay[^>]*loop[^>]*muted[^>]*>/.test(html),
      "Video should autoplay, loop and be muted"
    );
  });

  test("English entry pages render their videos too", () => {
    const mineralia = readHtml("en/projects/mineralia-indisciplinada/index.html");
    const entranas = readHtml("en/projects/y-las-entranas-gritaron/index.html");
    assert.ok(mineralia.includes('<figure class="entry-video">'), "English Mineralia should render video");
    assert.ok(entranas.includes('<figure class="entry-video">'), "English Y las entrañas should render video");
  });
});

describe("Entry page with external URL", () => {
  test("entry page with externalUrl shows external link", () => {
    const html = readHtml("textos/azul-quantum/index.html");
    assert.ok(html.includes('<div class="entry-external-link"'), "Should have external link wrapper");
    assert.ok(html.includes('href="https://guadalajara90210.com'), "Should link to the external URL");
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
      sidebar.includes('href="/proyectos/corteza-liquida/') &&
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
    const css = readCss();
    assert.ok(css.includes(".entry-images"), "CSS should have entry-images styles");
    assert.ok(css.includes("flex-direction: column"), "Images should stack vertically");
  });

  test("entry images are responsive", () => {
    const css = readCss();
    assert.ok(css.includes("max-width: 100%"), "Images should be responsive");
  });

  test("body images never exceed the content column", () => {
    const bodyImg = declarationsFor(readCss(), ".entry-body img");
    assert.ok(/max-width:\s*100%/.test(bodyImg), "Body images should shrink to fit their container");
    assert.ok(/height:\s*auto/.test(bodyImg), "Body images should keep their aspect ratio");
    assert.ok(/display:\s*block/.test(bodyImg), "Body images should be block-level media");
  });
});
