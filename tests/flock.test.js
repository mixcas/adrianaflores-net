const { test, describe } = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const { siteDir, readHtml, readCss } = require("./helpers");

function declarationsFor(css, selector) {
  const withoutComments = css.replace(/\/\*[\s\S]*?\*\//g, "");
  const rules = [...withoutComments.matchAll(/([^{}]+)\{([^}]*)\}/g)];
  const declarations = [];
  for (const [, selectorList, ruleDeclarations] of rules) {
    const selectors = selectorList.split(",").map((s) => s.trim());
    if (selectors.includes(selector)) declarations.push(ruleDeclarations);
  }
  return declarations.join("\n");
}

function mediaBlock(css, query) {
  const blocks = [];
  let cursor = 0;
  while ((cursor = css.indexOf(query, cursor)) !== -1) {
    const open = css.indexOf("{", cursor);
    let depth = 1;
    let end = open + 1;
    while (end < css.length && depth > 0) {
      if (css[end] === "{") depth++;
      else if (css[end] === "}") depth--;
      end++;
    }
    blocks.push(css.slice(open + 1, end - 1));
    cursor = end;
  }
  return blocks;
}

const HOMES = ["index.html", "en/index.html"];
const INTERIORS = ["sobre-mi/index.html", "en/about/index.html"];

describe("Flock - homepage markup", () => {
  for (const file of HOMES) {
    test(`${file} mounts the decorative flock layer`, () => {
      const html = readHtml(file);
      const layer = html.match(/<div class="flock-layer"[^>]*>[\s\S]*?<\/div>/);
      assert.ok(layer, `${file} should have a flock layer`);
      assert.ok(
        layer[0].includes('aria-hidden="true"'),
        "The flock layer should be hidden from assistive technology"
      );
      assert.ok(
        layer[0].includes('<canvas class="flock-canvas">'),
        "The flock layer should contain the canvas"
      );
    });

    test(`${file} loads the flock scripts in order`, () => {
      const html = readHtml(file);
      assert.ok(
        html.includes('src="/assets/flock-core.js"'),
        `${file} should load the simulation core`
      );
      assert.ok(
        html.includes('src="/assets/flock.js"'),
        `${file} should load the page script`
      );
      assert.ok(
        html.indexOf("/assets/flock-core.js") < html.indexOf("/assets/flock.js"),
        "The simulation core should load before the page script"
      );
    });
  }
});

describe("Flock - interior pages stay still", () => {
  for (const file of INTERIORS) {
    test(`${file} has no flock layer or scripts`, () => {
      const html = readHtml(file);
      assert.ok(!html.includes("flock-layer"), `${file} should not mount the flock layer`);
      assert.ok(!html.includes("flock-core.js"), `${file} should not load the simulation core`);
      assert.ok(!html.includes('src="/assets/flock.js"'), `${file} should not load the page script`);
    });
  }
});

describe("Flock - layer styles", () => {
  test("the layer is fixed, full-viewport, pointer-transparent and behind content", () => {
    const declarations = declarationsFor(readCss(), ".flock-layer");
    assert.match(declarations, /position:\s*fixed/, "Layer should follow the viewport");
    assert.match(declarations, /inset:\s*0/, "Layer should cover the viewport");
    assert.match(declarations, /pointer-events:\s*none/, "Layer should take no pointer input");
    assert.match(declarations, /z-index:\s*-1/, "Layer should paint behind every other element");
  });

  test("the canvas fills the layer without taking part in layout", () => {
    const declarations = declarationsFor(readCss(), ".flock-canvas");
    assert.match(declarations, /display:\s*block/, "Canvas should be a block box");
    assert.match(declarations, /width:\s*100%/, "Canvas should span the layer");
    assert.match(declarations, /height:\s*100%/, "Canvas should fill the layer");
  });

  test("the layer fades in over about a second", () => {
    const declarations = declarationsFor(readCss(), ".flock-layer");
    const animation = declarations.match(/animation:[^;]*?(\d*\.?\d+)s/);
    assert.ok(animation, "Layer should fade in with an animation");
    const seconds = Number(animation[1]);
    assert.ok(
      seconds >= 0.5 && seconds <= 2,
      `Fade should last about a second, got ${seconds}s`
    );
  });

  test("reduced motion removes the layer at the stylesheet level", () => {
    const blocks = mediaBlock(readCss(), "@media (prefers-reduced-motion: reduce)");
    const hidden = blocks.some((block) =>
      /display:\s*none/.test(declarationsFor(block, ".flock-layer"))
    );
    assert.ok(hidden, "Reduced motion should hide the layer before any script runs");
  });
});

describe("Flock - scripts", () => {
  function readAsset(file) {
    return fs.readFileSync(path.join(siteDir, "assets", file), "utf-8");
  }

  test("the simulation core and page script ship in the build", () => {
    for (const file of ["flock-core.js", "flock.js"]) {
      assert.ok(
        fs.existsSync(path.join(siteDir, "assets", file)),
        `${file} should be copied into the build`
      );
    }
  });

  test("the page script caps the device pixel ratio at 2", () => {
    assert.match(
      readAsset("flock.js"),
      /Math\.min\([^)]*devicePixelRatio[^)]*,\s*2\s*\)/,
      "Retina screens should not render more than twice the pixels"
    );
  });

  test("the page script re-measures the canvas on resize", () => {
    assert.match(
      readAsset("flock.js"),
      /addEventListener\(\s*["']resize["']/,
      "The canvas should follow the viewport"
    );
  });

  test("the page script honours reduced motion", () => {
    assert.match(
      readAsset("flock.js"),
      /prefers-reduced-motion:\s*reduce/,
      "The simulation should never be created for reduced-motion visitors"
    );
  });

  test("the page script declines to run without Canvas 2D", () => {
    assert.match(
      readAsset("flock.js"),
      /getContext\(\s*["']2d["']\s*\)/,
      "A browser without Canvas 2D should keep today's homepage"
    );
  });
});
