const { test, describe } = require("node:test");
const assert = require("node:assert");
const { fileExists, readHtml, getSidebar, getContentArea } = require("./helpers");

// These tests assume a production build (ELEVENTY_ENV=production).
// Run with: `npm run test:prod`
// They verify that draft entries are completely absent from the built site.

describe("Draft entries in production build", () => {
  test("draft entry page does not exist", () => {
    assert.ok(
      !fileExists("proyectos/proyecto-draft/index.html"),
      "Draft entry page should NOT exist in production build"
    );
  });

  test("draft entry does not appear in sidebar", () => {
    const html = readHtml("proyectos/corteza-liquida/index.html");
    const sidebar = getSidebar(html);
    assert.ok(
      !sidebar.includes("proyecto-draft"),
      "Sidebar should NOT contain link to draft entry in production"
    );
    assert.ok(
      !sidebar.includes("draft-label"),
      "Sidebar should NOT have any draft labels in production"
    );
  });

  test("draft entry does not appear in category listing", () => {
    const html = readHtml("proyectos/index.html");
    const content = getContentArea(html);
    assert.ok(
      !content.includes("Proyecto en proceso"),
      "Category listing should NOT include draft entry title in production"
    );
    assert.ok(
      !content.includes("draft-banner"),
      "Category listing should NOT have draft banner in production"
    );
    assert.ok(
      !content.includes("draft-label"),
      "Category listing should NOT have draft labels in production"
    );
  });

  test("published entries are still present and unaffected", () => {
    assert.ok(
      fileExists("proyectos/corteza-liquida/index.html"),
      "Published entry should exist in production build"
    );
    const html = readHtml("proyectos/corteza-liquida/index.html");
    assert.ok(
      html.includes("Corteza líquida"),
      "Published entry should render its title"
    );
    assert.ok(
      !html.includes("draft-banner"),
      "Published entry should not have draft banner"
    );
  });
});
