const { test, describe } = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const zlib = require("node:zlib");
const {
  siteDir,
  readHtml,
  readCss,
  readAsset,
  declarationsFor,
  mediaBlock,
} = require("./helpers");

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
        !html.includes('src="/assets/flock-panel.js"'),
        `${file} should not load the temporarily disabled tuning panel`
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
      assert.ok(!html.includes("flock-panel.js"), `${file} should not load the tuning panel`);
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

  test("the temporary tuning panel is pinned bottom-left at sidebar width", () => {
    const declarations = declarationsFor(readCss(), ".flock-tune");
    assert.match(declarations, /position:\s*fixed/, "Panel should be fixed to the viewport");
    assert.match(declarations, /left:\s*var\(--space-4\)/, "Panel should sit bottom-left");
    assert.match(declarations, /bottom:\s*var\(--space-4\)/, "Panel should sit bottom-left");
    assert.match(declarations, /width:\s*340px/, "Panel should match the sidebar width");
  });
});

describe("Flock - scripts", () => {
  test("the simulation core and page script ship in the build", () => {
    for (const file of ["flock-core.js", "flock.js", "flock-panel.js"]) {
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

  test("the tuning panel links sliders and number inputs to the defaults", () => {
    const panel = readAsset("flock-panel.js");
    assert.match(panel, /FlockCore\.defaults/, "The panel should edit the tuning block");
    assert.match(panel, /type = "range"/, "Each control should have a slider");
    assert.match(panel, /type = "number"/, "Each control should have a number input");
    assert.match(panel, /addEventListener\("input"/, "Inputs should update live");
  });

  test("the flock flows freely without measuring keep-out zones", () => {
    const page = readAsset("flock.js");
    assert.ok(
      !/measureKeepOut|setKeepOut|NAV_SELECTOR/.test(page),
      "The page should not measure the name or navigation as obstacles"
    );
    assert.ok(
      !/querySelector(All)?\(\s*["']\.site-title["']\s*\)/.test(page),
      "The name should not be treated as a keep-out zone"
    );
    assert.ok(
      !/setKeepOut/.test(readAsset("flock-core.js")),
      "The simulation core should not expose keep-out zones"
    );
  });
});

describe("Flock - transfer weight", () => {
  test("the flock scripts and stylesheet gzip to at most 20 KB", () => {
    let total = 0;
    for (const file of ["flock-core.js", "flock.js", "flock-panel.js", "style.css"]) {
      total += zlib.gzipSync(
        fs.readFileSync(path.join(siteDir, "assets", file))
      ).length;
    }
    assert.ok(
      total > 0,
      "The built flock assets should exist"
    );
    assert.ok(
      total <= 20 * 1024,
      `Flock scripts plus stylesheet should gzip to 20 KB or less, got ${total} bytes`
    );
  });
});
