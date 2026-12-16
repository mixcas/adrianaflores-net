const { test, describe } = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const { readHtml, getSidebar, getTopBar, getContentArea } = require("./helpers");

const rootDir = path.join(__dirname, "..");
const contentDir = path.join(rootDir, "content");
const uploadsDir = path.join(rootDir, "src", "uploads");

function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    return entry.isDirectory() ? walk(full) : [full];
  });
}

const markdownFiles = walk(contentDir).filter((file) => file.endsWith(".md"));

describe("Content source safety", () => {
  test("Liquid tags do not contain Markdown backslash escapes", () => {
    const broken = [];
    for (const file of markdownFiles) {
      const text = fs.readFileSync(file, "utf-8");
      const tags = text.match(/\{%[\s\S]*?%\}|\{\{[\s\S]*?\}\}/g) || [];
      for (const tag of tags) {
        if (/\\[!-/:-@[-`{-~]/.test(tag)) {
          broken.push(`${path.relative(contentDir, file)}: ${tag.trim()}`);
        }
      }
    }
    assert.deepStrictEqual(
      broken,
      [],
      `Liquid tags contain backslash-escaped punctuation (Pages CMS does this):\n${broken.join("\n")}`
    );
  });

  test("video shortcode sources resolve to uploaded files", () => {
    const missing = [];
    for (const file of markdownFiles) {
      const text = fs.readFileSync(file, "utf-8");
      for (const match of text.matchAll(/\{%\s*video\s+"([^"]+)"/g)) {
        const src = match[1];
        if (!fs.existsSync(path.join(uploadsDir, src.replace(/^\/uploads\//, "")))) {
          missing.push(`${path.relative(contentDir, file)}: ${src}`);
        }
      }
    }
    assert.deepStrictEqual(missing, [], `Missing video uploads:\n${missing.join("\n")}`);
  });
});

describe("Markdown entries render inside the site layout", () => {
  test("every markdown entry output has sidebar, top bar and content area", () => {
    const missing = [];
    for (const file of markdownFiles) {
      const rel = path.relative(contentDir, file).replace(/\.md$/, "");
      const output = `${rel.split(path.sep).join("/")}/index.html`;
      let html;
      try {
        html = readHtml(output);
      } catch {
        missing.push(`${output} was not built`);
        continue;
      }
      const contentArea = getContentArea(html);
      if (!getSidebar(html) || !getTopBar(html) || !contentArea.includes('<article class="entry"')) {
        missing.push(`${output} is missing the base or entry layout`);
      }
    }
    assert.deepStrictEqual(missing, [], missing.join("\n"));
  });
});
