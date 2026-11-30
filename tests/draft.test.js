const { test, describe } = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const { siteDir, readHtml, fileExists, getSidebar, getContentArea } = require("./helpers");

// These tests assume a dev-mode build (default: ELEVENTY_ENV not set to "production").
// The default `npm test` builds in dev mode, so drafts should be visible.

describe("Draft entries in dev build", () => {
  test("draft entry page exists and is accessible", () => {
    assert.ok(
      fileExists("proyectos/proyecto-draft/index.html"),
      "Draft entry page should exist in dev build"
    );
  });

  test("draft entry page has noindex meta tag", () => {
    const html = readHtml("proyectos/proyecto-draft/index.html");
    assert.ok(
      html.includes('<meta name="robots" content="noindex">'),
      "Draft entry page should have noindex meta tag in dev build"
    );
  });

  test("draft entry page shows draft banner", () => {
    const html = readHtml("proyectos/proyecto-draft/index.html");
    assert.ok(
      html.includes("draft-banner"),
      "Draft entry page should have a draft banner"
    );
    assert.ok(
      html.includes("borrador") || html.includes("Borrador"),
      "Draft banner should mention 'borrador' in Spanish"
    );
  });

  test("draft entry page shows draft label next to title", () => {
    const html = readHtml("proyectos/proyecto-draft/index.html");
    assert.ok(
      html.includes("draft-label"),
      "Draft entry title should have a draft label"
    );
  });

  test("draft entry appears in sidebar with draft label", () => {
    const html = readHtml("proyectos/proyecto-draft/index.html");
    const sidebar = getSidebar(html);
    assert.ok(
      sidebar.includes("proyecto-draft"),
      "Sidebar should contain link to draft entry"
    );
    assert.ok(
      sidebar.includes("draft-label"),
      "Sidebar should show draft label for the draft entry"
    );
  });

  test("draft entry appears in category listing with draft label", () => {
    const html = readHtml("proyectos/index.html");
    const content = getContentArea(html);
    assert.ok(
      content.includes("Proyecto en proceso"),
      "Category listing should include the draft entry title"
    );
    // The draft label should appear somewhere near the entry
    assert.ok(
      content.includes("draft-label"),
      "Category listing should show draft label for the draft entry"
    );
  });
});

describe("Draft CSS", () => {
  const { readCss } = require("./helpers");

  test("CSS includes draft-label styles", () => {
    const css = readCss();
    assert.ok(css.includes(".draft-label"), "CSS should have draft-label styles");
  });

  test("CSS includes draft-banner styles", () => {
    const css = readCss();
    assert.ok(css.includes(".draft-banner"), "CSS should have draft-banner styles");
  });
});

describe("Non-draft entries are not affected", () => {
  test("published entry does not have noindex meta tag", () => {
    const html = readHtml("proyectos/corteza-liquida/index.html");
    assert.ok(
      !html.includes('<meta name="robots" content="noindex">'),
      "Published entries should not have noindex meta tag"
    );
  });

  test("published entry does not show draft banner", () => {
    const html = readHtml("proyectos/corteza-liquida/index.html");
    assert.ok(
      !html.includes("draft-banner"),
      "Published entries should not have draft banner"
    );
  });

  test("published entry sidebar links do not have draft labels", () => {
    const html = readHtml("proyectos/corteza-liquida/index.html");
    const sidebar = getSidebar(html);
    // Extract all sidebar links
    const linkMatches = [...sidebar.matchAll(/href="([^"]+)"/g)];
    const nonDraftLinks = linkMatches.filter(
      m => !m[1].includes("proyecto-draft")
    );
    // All non-draft links should not have draft-label adjacent
    // This is a bit tricky — just verify the draft-label count matches
    // the number of draft entries (1 in our test fixture)
    const draftLabelCount = (sidebar.match(/draft-label/g) || []).length;
    assert.strictEqual(
      draftLabelCount,
      1,
      "Sidebar should have exactly one draft label (for the draft entry)"
    );
  });
});
