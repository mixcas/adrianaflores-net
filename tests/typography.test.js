const { test, describe } = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const { siteDir, readHtml, extractBetween, readCss } = require("./helpers");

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

describe("Font files", () => {
  test("self-hosted woff2 files are copied to the site", () => {
    const files = [
      "marcellus-regular.woff2",
      "space-mono-regular.woff2",
      "space-mono-bold.woff2",
      "space-mono-italic.woff2",
    ];
    for (const file of files) {
      assert.ok(
        fs.existsSync(path.join(siteDir, "assets", "fonts", file)),
        `${file} should be published under /assets/fonts/`
      );
    }
  });

  test("OFL licenses ship with the fonts", () => {
    const fontsDir = path.join(siteDir, "assets", "fonts");
    const entries = fs.readdirSync(fontsDir);
    assert.ok(entries.some((f) => f.includes("OFL")), "OFL license files should be published");
  });

  test("no third-party font requests are made", () => {
    const html = readHtml("index.html");
    const css = readCss();
    assert.ok(!html.includes("fonts.googleapis.com"), "HTML should not request Google Fonts");
    assert.ok(!html.includes("fonts.gstatic.com"), "HTML should not request Google Fonts");
    assert.ok(!css.includes("fonts.googleapis.com"), "CSS should not request Google Fonts");
    assert.ok(!css.includes("fonts.gstatic.com"), "CSS should not request Google Fonts");
  });
});

describe("Font loading", () => {
  test("both fonts are preloaded", () => {
    const html = readHtml("index.html");
    assert.ok(
      html.includes('<link rel="preload" href="/assets/fonts/marcellus-regular.woff2" as="font" type="font/woff2" crossorigin>'),
      "Marcellus should be preloaded"
    );
    assert.ok(
      html.includes('<link rel="preload" href="/assets/fonts/space-mono-regular.woff2" as="font" type="font/woff2" crossorigin>'),
      "Space Mono should be preloaded"
    );
  });

  test("CSS declares all four real font cuts", () => {
    const css = readCss();
    assert.ok(/font-family:\s*"Marcellus"/.test(css), "Marcellus @font-face should exist");
    assert.ok(css.includes("/assets/fonts/marcellus-regular.woff2"), "Marcellus file should be referenced");
    assert.ok(css.includes("/assets/fonts/space-mono-regular.woff2"), "Space Mono regular should be referenced");
    assert.ok(css.includes("/assets/fonts/space-mono-bold.woff2"), "Space Mono bold should be referenced");
    assert.ok(css.includes("/assets/fonts/space-mono-italic.woff2"), "Space Mono italic should be referenced");
    assert.ok(css.includes("font-display: swap"), "Fonts should swap while loading");
  });

  test("synthetic bold and italic are disabled", () => {
    const css = readCss();
    assert.ok(css.includes("font-synthesis: none"), "Font synthesis should be disabled");
  });
});

describe("Design tokens", () => {
  test("one rem equals 14px at the browser default", () => {
    const html = declarationsFor(readCss(), "html");
    assert.ok(
      html.includes("font-size: 87.5%"),
      "Root font-size should be 87.5% of the 16px default (14px per rem)"
    );
  });

  test("display and mono families are defined as tokens", () => {
    const root = declarationsFor(readCss(), ":root");
    assert.ok(root.includes("--font-display:"), ":root should define --font-display");
    assert.ok(root.includes("--font-mono:"), ":root should define --font-mono");
  });

  test("body text uses Space Mono with system mono fallbacks", () => {
    const body = declarationsFor(readCss(), "body");
    assert.ok(body.includes("font-family: var(--font-mono)"), "Body should use the mono token");
    const root = declarationsFor(readCss(), ":root");
    assert.ok(root.includes("ui-monospace"), "Mono fallback stack should include ui-monospace");
  });

  test("Marcellus falls back to Georgia", () => {
    const root = declarationsFor(readCss(), ":root");
    assert.ok(root.includes("Georgia"), "Display fallback stack should include Georgia");
  });
});

describe("Marcellus assignments", () => {
  const displaySelectors = [
    ".wordmark",
    ".top-link",
    ".sidebar-label",
    ".sidebar-link-category",
    ".page-title",
    ".site-title",
    ".entry-title",
  ];

  for (const selector of displaySelectors) {
    test(`${selector} uses Marcellus`, () => {
      const declarations = declarationsFor(readCss(), selector);
      assert.ok(
        declarations.includes("font-family: var(--font-display)"),
        `${selector} should use the display font`
      );
    });
  }

  test("title links inherit the display styling", () => {
    const declarations = declarationsFor(readCss(), ".entry-title a");
    assert.ok(declarations.includes("color: inherit"), "Title links should inherit the title color");
    assert.ok(declarations.includes("text-decoration: none"), "Title links should not be underlined at rest");
  });

  test("sidebar entry links stay in Space Mono", () => {
    const declarations = declarationsFor(readCss(), ".sidebar-link");
    assert.ok(
      !declarations.includes("var(--font-display)"),
      "Sidebar entry links should not use the display font"
    );
  });

  test("About and Contact page titles use the display font like other titles", () => {
    const about = readHtml("sobre-mi/index.html");
    assert.ok(
      /<h1 class="entry-title">Sobre mí<\/h1>/.test(about),
      "About page should render its title as an entry-title h1"
    );
    assert.ok(!about.includes("plain-page"), "About page should not opt out of the display title");

    const contact = readHtml("contacto/index.html");
    assert.ok(
      /<h1 class="entry-title">Contacto<\/h1>/.test(contact),
      "Contact page should render its title as an entry-title h1"
    );
    assert.ok(!contact.includes("plain-page"), "Contact page should not opt out of the display title");
  });
});

describe("Space Mono holds its ground", () => {
  test("draft markers stay in Space Mono, even inside a display title", () => {
    const css = readCss();
    assert.ok(
      declarationsFor(css, ".draft-label").includes("font-family: var(--font-mono)"),
      "Draft labels should be forced back to the mono font"
    );
    assert.ok(
      declarationsFor(css, ".draft-banner").includes("font-family: var(--font-mono)"),
      "Draft banners should use the mono font"
    );
  });

  test("the active Proyectos label is marked and underlined", () => {
    const html = readHtml("proyectos/index.html");
    const sidebar = html.match(/<nav class="sidebar"[^>]*>[\s\S]*?<\/nav>/)[0];
    assert.ok(
      /href="\/proyectos\/"[^>]*class="sidebar-label active"/.test(sidebar),
      "Proyectos label should carry the active class on its category page"
    );

    const declarations = declarationsFor(readCss(), ".sidebar-label.active");
    assert.ok(declarations.includes("text-decoration: underline"), "Active sidebar label should be underlined");
    assert.ok(declarations.includes("text-underline-offset"), "Active underline should be offset");
  });
});

describe("No faux weight or transform", () => {
  test("nav labels are not uppercased by CSS", () => {
    const declarations = declarationsFor(readCss(), ".sidebar-label");
    assert.ok(!declarations.includes("text-transform"), "Sidebar labels should keep their authored casing");
  });

  test("nav links never set font-weight", () => {
    const selectors = [
      ".top-link",
      ".top-link.active",
      ".sidebar-label",
      ".sidebar-link",
      ".sidebar-link.active",
      ".sidebar-link-category",
      ".sidebar-link-category.active",
    ];
    for (const selector of selectors) {
      const declarations = declarationsFor(readCss(), selector);
      assert.ok(!declarations.includes("font-weight"), `${selector} should not set font-weight`);
    }
  });

  test("active Marcellus links are marked with an underline", () => {
    const declarations = declarationsFor(readCss(), ".top-link.active");
    assert.ok(declarations.includes("text-decoration: underline"), "Active top link should be underlined");
    assert.ok(declarations.includes("text-underline-offset"), "Active underline should be offset");
  });
});

describe("Home hero", () => {
  test("Spanish home renders the name in title case inside an h1", () => {
    const contentArea = extractBetween(readHtml("index.html"), '<main class="content-area">', "</main>");
    assert.ok(
      contentArea.trim().startsWith('<h1 class="site-title">Adriana Flores</h1>'),
      "Home should open with an h1.site-title reading Adriana Flores"
    );
  });

  test("English home renders the name in title case inside an h1", () => {
    const contentArea = extractBetween(readHtml("en/index.html"), '<main class="content-area">', "</main>");
    assert.ok(
      contentArea.trim().startsWith('<h1 class="site-title">Adriana Flores</h1>'),
      "English home should open with an h1.site-title reading Adriana Flores"
    );
  });

  test("the header carries the name as a wordmark on every page", () => {
    const topBar = extractBetween(readHtml("index.html"), '<header class="top-bar">', "</header>");
    assert.ok(topBar.includes('class="wordmark"'), "Top bar should contain a wordmark");
    assert.ok(topBar.includes("Adriana Flores"), "Wordmark should read Adriana Flores");
    assert.ok(topBar.includes('href="/"'), "Spanish wordmark should link home");

    const enTopBar = extractBetween(readHtml("en/index.html"), '<header class="top-bar">', "</header>");
    assert.ok(enTopBar.includes('href="/en/"'), "English wordmark should link to the English home");
  });
});

describe("Category view titles", () => {
  test("Spanish category pages open with their name in an h1", () => {
    const cases = [
      ["proyectos/index.html", "Proyectos Curatoriales"],
      ["textos/index.html", "Textos"],
      ["conferencias-talleres/index.html", "Conferencias y talleres"],
      ["prensa/index.html", "Prensa"],
    ];
    for (const [file, name] of cases) {
      const contentArea = extractBetween(readHtml(file), '<main class="content-area">', "</main>");
      assert.ok(
        contentArea.trim().startsWith(`<h1 class="page-title">${name}</h1>`),
        `${file} should open with an h1.page-title reading ${name}`
      );
    }
  });

  test("English category pages open with their name in an h1", () => {
    const cases = [
      ["en/projects/index.html", "Curatorial Projects"],
      ["en/writings/index.html", "Writings"],
      ["en/talks-workshops/index.html", "Talks &amp; Workshops"],
      ["en/press/index.html", "Press"],
    ];
    for (const [file, name] of cases) {
      const contentArea = extractBetween(readHtml(file), '<main class="content-area">', "</main>");
      assert.ok(
        contentArea.trim().startsWith(`<h1 class="page-title">${name}</h1>`),
        `${file} should open with an h1.page-title reading ${name}`
      );
    }
  });

  test("entry pages and about pages do not get a category heading", () => {
    const entry = extractBetween(readHtml("proyectos/corteza-liquida/index.html"), '<main class="content-area">', "</main>");
    assert.ok(entry.includes('class="entry-title"'), "Sanity check: entry content should be inside the main area");
    assert.ok(!entry.includes('class="page-title"'), "Entry page should not have a category heading");

    const about = extractBetween(readHtml("sobre-mi/index.html"), '<main class="content-area">', "</main>");
    assert.ok(about.includes('class="entry-title"'), "Sanity check: about content should be inside the main area");
    assert.ok(!about.includes('class="page-title"'), "About page should not have a category heading");
  });
});
