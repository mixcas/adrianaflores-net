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
      "nunito-sans-roman.woff2",
      "nunito-sans-italic.woff2",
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
    assert.ok(entries.includes("OFL-Marcellus.txt"), "Marcellus OFL license should be published");
    assert.ok(entries.includes("OFL-NunitoSans.txt"), "Nunito Sans OFL license should be published");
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
      html.includes('<link rel="preload" href="/assets/fonts/nunito-sans-roman.woff2" as="font" type="font/woff2" crossorigin>'),
      "Nunito Sans should be preloaded"
    );
  });

  test("CSS declares the display face and both body cuts", () => {
    const css = readCss();
    assert.ok(/font-family:\s*"Marcellus"/.test(css), "Marcellus @font-face should exist");
    assert.ok(css.includes("/assets/fonts/marcellus-regular.woff2"), "Marcellus file should be referenced");
    assert.ok(/font-family:\s*"Nunito Sans"/.test(css), "Nunito Sans @font-face should exist");
    assert.ok(css.includes("/assets/fonts/nunito-sans-roman.woff2"), "Nunito Sans roman should be referenced");
    assert.ok(css.includes("/assets/fonts/nunito-sans-italic.woff2"), "Nunito Sans italic should be referenced");
    assert.ok(css.includes("font-weight: 200 1000"), "Nunito Sans should declare its variable weight range");
    assert.ok(css.includes("font-display: swap"), "Fonts should swap while loading");
  });

  test("synthetic bold and italic are disabled", () => {
    const css = readCss();
    assert.ok(css.includes("font-synthesis: none"), "Font synthesis should be disabled");
  });
});

describe("Design tokens", () => {
  test("one rem equals 16px at the browser default", () => {
    const html = declarationsFor(readCss(), "html");
    assert.ok(
      html.includes("font-size: 100%"),
      "Root font-size should stay at the browser default (16px per rem)"
    );
  });

  test("font sizes come from one 1.414 modular scale", () => {
    const root = declarationsFor(readCss(), ":root");
    assert.ok(root.includes("--text-body: 1rem"), "Body should be the 16px base");
    assert.ok(root.includes("--text-lead: 1.4375rem"), "Step +1 should be 23px");
    assert.ok(
      root.includes("--text-wordmark: 2rem"),
      "The wordmark should take step +2 (32px) so the name outranks the nav labels"
    );
    assert.ok(
      root.includes("--text-title: clamp(1.9375rem,") && root.includes("2.8125rem"),
      "Entry titles should flex from 31px to 45px (step +3)"
    );
    assert.ok(
      root.includes("--text-display: clamp(") && root.includes("4rem"),
      "Display titles should flex from 39px to 64px (step +4)"
    );
    assert.ok(
      root.includes("--text-hero: clamp(") && root.includes("8rem"),
      "The home name should flex from 61px to 128px (step +6)"
    );
    assert.ok(
      root.includes("--text-meta: var(--text-body)"),
      "Metadata should share the body size, not drop below it"
    );
  });

  test("body copy is capped at a readable measure", () => {
    const entryBody = declarationsFor(readCss(), ".entry-body > :not(figure)");
    assert.ok(
      /max-width:\s*60ch/.test(entryBody),
      "Entry body prose should be limited to roughly 70 characters per line"
    );
  });

  test("body copy has no first-line indent", () => {
    const css = readCss();
    const entryBody = declarationsFor(css, ".entry-body > :not(figure)");
    assert.ok(
      !/text-indent/.test(entryBody),
      "Entry body prose should not indent its first line"
    );
    assert.ok(
      !/text-indent/.test(css),
      "Stylesheet should not apply text-indent anywhere"
    );
  });

  test("headings balance and running text uses pretty wrapping", () => {
    const css = readCss();
    assert.ok(
      declarationsFor(css, "h1").includes("text-wrap: balance"),
      "Headings should balance their line breaks"
    );
    assert.ok(
      declarationsFor(css, "p").includes("text-wrap: pretty"),
      "Paragraphs should avoid orphans with pretty wrapping"
    );
    assert.ok(
      declarationsFor(css, ".entry-title").includes("text-wrap: balance"),
      "Entry titles should balance their line breaks"
    );
  });

  test("display and body families are defined as tokens", () => {
    const root = declarationsFor(readCss(), ":root");
    assert.ok(root.includes("--font-display:"), ":root should define --font-display");
    assert.ok(root.includes("--font-body:"), ":root should define --font-body");
  });

  test("body text uses Nunito Sans with system sans fallbacks", () => {
    const body = declarationsFor(readCss(), "body");
    assert.ok(body.includes("font-family: var(--font-body)"), "Body should use the body token");
    const root = declarationsFor(readCss(), ":root");
    assert.ok(root.includes("ui-sans-serif"), "Body fallback stack should include ui-sans-serif");
    assert.ok(root.includes("system-ui"), "Body fallback stack should include system-ui");
  });

  test("monospace is scoped to technical content", () => {
    const css = readCss();
    assert.ok(
      declarationsFor(css, "code").includes("font-family: var(--font-mono)"),
      "Code should use the monospace stack"
    );
    const root = declarationsFor(css, ":root");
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
    ".sidebar-lang-switcher a",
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

  test("sidebar entry links use the body face, not the display face", () => {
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

describe("The body face holds its ground", () => {
  test("draft markers stay in the body face, even inside a display title", () => {
    const css = readCss();
    assert.ok(
      declarationsFor(css, ".draft-label").includes("font-family: var(--font-body)"),
      "Draft labels should be forced back to the body font"
    );
    assert.ok(
      declarationsFor(css, ".draft-banner").includes("font-family: var(--font-body)"),
      "Draft banners should use the body font"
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
  test("the home name is one scale step above page titles", () => {
    const declarations = declarationsFor(readCss(), ".site-title");
    assert.ok(
      declarations.includes("font-size: var(--text-hero)"),
      "Home name should use the hero size, not the display size"
    );
  });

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

  test("the wordmark appears on interior pages, not the homepage", () => {
    const topBar = extractBetween(readHtml("sobre-mi/index.html"), '<header class="top-bar">', "</header>");
    assert.ok(topBar.includes('class="wordmark"'), "Top bar should contain a wordmark");
    assert.ok(topBar.includes("Adriana Flores"), "Wordmark should read Adriana Flores");
    assert.ok(topBar.includes('href="/"'), "Spanish wordmark should link home");

    const enTopBar = extractBetween(readHtml("en/about/index.html"), '<header class="top-bar">', "</header>");
    assert.ok(enTopBar.includes('href="/en/"'), "English wordmark should link to the English home");

    const homeTopBar = extractBetween(readHtml("index.html"), '<header class="top-bar">', "</header>");
    assert.ok(!homeTopBar.includes('class="wordmark"'), "Homepage should not repeat the wordmark");
  });

  test("the wordmark is set one step above the nav labels", () => {
    const declarations = declarationsFor(readCss(), ".wordmark");
    assert.ok(
      declarations.includes("font-size: var(--text-wordmark)"),
      "The wordmark should use the step +2 size token"
    );
    assert.ok(
      !declarations.includes("font-size: var(--text-lead)"),
      "The wordmark should no longer share the nav label size"
    );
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
