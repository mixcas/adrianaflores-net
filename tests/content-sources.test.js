const { test, describe } = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const { readHtml } = require("./helpers");

const contentDir = path.join(__dirname, "..", "content");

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
      if (
        !html.includes('<nav class="sidebar"') ||
        !html.includes('<header class="top-bar"') ||
        !html.includes('<main class="content-area"')
      ) {
        missing.push(`${output} is missing the base layout`);
      }
    }
    assert.deepStrictEqual(missing, [], missing.join("\n"));
  });

  test("mineralia indisciplinada renders its video with the real filename", () => {
    const html = readHtml("proyectos/mineralia-indisciplinada/index.html");
    assert.ok(
      html.includes(
        '<source src="/uploads/proyectos/mineralia-indisciplinada/Reel_chopo_audio.mp4" type="video/mp4">'
      ),
      "Video shortcode should point at Reel_chopo_audio.mp4 without escapes"
    );
  });
});
