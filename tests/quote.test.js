const { test, describe } = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const yaml = require("js-yaml");
const { readCss, declarationsFor } = require("./helpers");

const repoRoot = path.join(__dirname, "..");
const pagesConfig = yaml.load(
  fs.readFileSync(path.join(repoRoot, ".pages.yml"), "utf8")
);

function richTextFields() {
  const fields = [];
  for (const collection of pagesConfig.content || []) {
    for (const field of collection.fields || []) {
      if (field.type === "rich-text") fields.push({ collection, field });
    }
  }
  return fields;
}

describe("Right quote in Pages CMS", () => {
  test("every rich-text body offers the right-quote snippet in the slash menu", () => {
    const fields = richTextFields();
    assert.ok(fields.length > 0, "Expected rich-text body fields in .pages.yml");

    for (const { collection, field } of fields) {
      const options = field.options || {};
      const label = `${collection.name}.${field.name}`;
      const snippets = options.snippets || [];
      const snippet = snippets.find((item) => /right quote|cita a la derecha/i.test(item.label || ""));

      assert.ok(snippet, `${label} should include a right-quote snippet`);
      assert.match(
        snippet.source,
        /<div class="quote-right" align="right">\s*<blockquote>[\s\S]*<\/blockquote>\s*<\/div>/,
        `${label} snippet should align the semantic blockquote wrapper to the right for the editor preview`
      );
      assert.ok(
        (options.html && options.html.keep || []).includes("div.quote-right"),
        `${label} should keep the quote-right wrapper editable in the visual editor`
      );
      assert.ok(
        (options.html && options.html.attributes || []).includes("align"),
        `${label} should preserve the align attribute in the visual editor`
      );
    }
  });

  test("quotes do not inherit the prose first-line indent", () => {
    const base = declarationsFor(readCss(), ".entry-body blockquote");
    assert.ok(/text-indent:\s*0/.test(base), "Quotes should drop the prose indent");
  });

  test("right quote keeps the quote styling with right alignment and mirrored border", () => {
    const css = readCss();
    const base = declarationsFor(css, ".entry-body blockquote");
    assert.ok(/border-left:\s*3px solid var\(--color-ink-muted\)/.test(base), "Normal quotes keep their left border");
    assert.ok(/color:\s*var\(--color-ink-muted\)/.test(base), "Normal quotes keep their muted ink");
    assert.ok(/font-style:\s*italic/.test(base), "Normal quotes keep their italic style");

    const wrapper = declarationsFor(css, ".entry-body .quote-right");
    assert.ok(/text-indent:\s*0/.test(wrapper), "Right quote wrapper should drop the prose indent");

    const quote = declarationsFor(css, ".entry-body .quote-right blockquote");
    assert.ok(/text-align:\s*right/.test(quote), "Right quotes should align text to the right");
    assert.ok(/border-left:\s*(0|none)/.test(quote), "Right quotes should remove the left border");
    assert.ok(
      /border-right:\s*3px solid var\(--color-ink-muted\)/.test(quote),
      "Right quotes should mirror the quote border to the right"
    );
  });
});
