const { test, describe } = require("node:test");
const assert = require("node:assert");
const { readHtml, readCss } = require("./helpers");

function firstElementInBody(html) {
  const bodyStart = html.indexOf("<body>");
  const body = html.slice(bodyStart + "<body>".length);
  return body.match(/<([a-z][a-z0-9-]*)\b([^>]*)>/i);
}

function accessibleNames(html, containerClass) {
  const links = [
    ...html.matchAll(
      new RegExp(`<div class="${containerClass}">\\s*<a[^>]*>([\\s\\S]*?)</a>`, "g")
    ),
  ];
  return links.map(([, markup]) =>
    markup
      .replace(/<span aria-hidden="true">[\s\S]*?<\/span>/g, "")
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ")
      .trim()
  );
}

describe("Semantic structure - skip navigation", () => {
  const pages = [
    "index.html",
    "proyectos/index.html",
    "proyectos/penumbra/index.html",
    "en/index.html",
    "en/projects/index.html",
  ];

  for (const page of pages) {
    test(`${page} opens with a skip link`, () => {
      const first = firstElementInBody(readHtml(page));
      assert.ok(first, `${page} should have a body element`);
      assert.strictEqual(first[1], "a", "The skip link should be the first element in body");
      assert.ok(first[2].includes('class="skip-link"'), "The first link should be the skip link");
      assert.ok(first[2].includes('href="#main-content"'), "The skip link should target main");
    });
  }

  test("skip link text is localised", () => {
    assert.ok(
      readHtml("index.html").includes("Saltar al contenido principal"),
      "Spanish pages should label the skip link in Spanish"
    );
    assert.ok(
      readHtml("en/index.html").includes("Skip to main content"),
      "English pages should label the skip link in English"
    );
  });

  test("main is the programmatic focus target", () => {
    for (const page of ["index.html", "en/index.html"]) {
      const html = readHtml(page);
      assert.ok(
        html.includes('<main class="content-area" id="main-content" tabindex="-1">'),
        `${page} main should be focusable and carry the skip-link id`
      );
    }
  });

  test("main follows the repeated navigation", () => {
    const html = readHtml("index.html");
    assert.ok(
      html.indexOf('class="skip-link"') < html.indexOf('<header class="top-bar">'),
      "Skip link should come before the header"
    );
    assert.ok(
      html.indexOf('class="top-bar"') < html.indexOf('id="main-content"'),
      "Main should come after the repeated header content"
    );
  });
});

describe("Semantic structure - landmarks", () => {
  test("every nav landmark has a unique accessible name", () => {
    for (const page of ["index.html", "sobre-mi/index.html", "en/index.html", "en/about/index.html"]) {
      const html = readHtml(page);
      const navs = [...html.matchAll(/<nav\b[^>]*>/g)].map(([tag]) => tag);
      assert.ok(navs.length >= 1, `${page} should have navigation landmarks`);

      const labels = navs.map((tag) => {
        const match = tag.match(/aria-label="([^"]+)"/);
        return match ? match[1] : null;
      });
      assert.ok(labels.every(Boolean), `${page} navs should all be labelled`);
      assert.strictEqual(new Set(labels).size, labels.length, `${page} nav labels should be distinct`);
    }
  });

  test("landmark labels are localised", () => {
    const es = readHtml("index.html");
    assert.ok(es.includes('aria-label="Navegación principal"'), "Spanish sidebar should be labelled in Spanish");
    assert.ok(es.includes('aria-label="Navegación superior"'), "Spanish top nav should be labelled in Spanish");

    const en = readHtml("en/index.html");
    assert.ok(en.includes('aria-label="Main navigation"'), "English sidebar should be labelled in English");
    assert.ok(en.includes('aria-label="Top navigation"'), "English top nav should be labelled in English");
  });

  test("the mobile menu control is wired to its nav", () => {
    const es = readHtml("index.html");
    assert.ok(
      /<button class="hamburger" type="button" aria-label="Menú" aria-controls="sidebar" aria-expanded="false">/.test(es),
      "Spanish menu button should expose its target and state"
    );
    const en = readHtml("en/index.html");
    assert.ok(en.includes('aria-label="Menu"'), "English menu button should be labelled in English");
    assert.ok(en.includes('aria-controls="sidebar"'), "English menu button should expose its target");
  });

  test("the decorative overlay is hidden from assistive technology", () => {
    assert.ok(
      readHtml("index.html").includes('class="sidebar-overlay" id="sidebar-overlay" aria-hidden="true"'),
      "Overlay should not be announced"
    );
  });

  test("the closed mobile drawer is inert and Escape closes it", () => {
    const html = readHtml("index.html");
    assert.ok(
      html.includes("sidebar.setAttribute('inert', '')"),
      "Closed drawer should leave the tab order"
    );
    assert.ok(
      html.includes("mobileDrawer.addEventListener('change', syncDrawerInert)"),
      "Drawer state should follow viewport changes"
    );
    assert.ok(
      html.includes("event.key !== 'Escape'"),
      "Escape should close the open drawer"
    );
  });
});

describe("Semantic structure - current page", () => {
  test("active top-bar link is marked with aria-current", () => {
    const html = readHtml("sobre-mi/index.html");
    assert.ok(
      html.includes('class="top-link active" aria-current="page"'),
      "Active top link should expose the current page"
    );
  });

  test("active sidebar category is marked with aria-current", () => {
    const html = readHtml("proyectos/index.html");
    assert.ok(
      html.includes('class="sidebar-label active" aria-current="page"'),
      "Active category label should expose the current page"
    );
  });

  test("active sidebar entry is marked with aria-current", () => {
    const html = readHtml("proyectos/corteza-liquida/index.html");
    assert.ok(
      html.includes('class="sidebar-link active" aria-current="page"'),
      "Active entry link should expose the current page"
    );
  });
});

describe("Semantic structure - headings", () => {
  test("desktop category h1 stays in the accessibility tree", () => {
    const css = readCss();
    assert.ok(
      !/\.page-title\s*\{[^}]*display:\s*none/.test(css),
      "page-title should not be removed with display: none"
    );
    assert.ok(
      /@media \(min-width: 769px\)[\s\S]*?\.page-title\s*\{[^}]*clip:\s*rect/.test(css),
      "page-title should be visually hidden on desktop instead"
    );
  });

  test("category pages keep a single h1", () => {
    const html = readHtml("proyectos/index.html");
    assert.strictEqual((html.match(/<h1\b/g) || []).length, 1, "Category page should have one h1");
    assert.ok(html.includes('<h1 class="page-title">Proyectos Curatoriales</h1>'));
  });
});

describe("Semantic structure - contact information", () => {
  test("contact details are wrapped in an address element", () => {
    for (const page of ["contacto/index.html", "en/contact/index.html"]) {
      const html = readHtml(page);
      assert.ok(html.includes("<address>"), `${page} should mark up contact details as an address`);
      assert.ok(
        /<address>[\s\S]*adfloressuarez@gmail\.com[\s\S]*<\/address>/.test(html),
        `${page} address should contain the email`
      );
    }
  });

  test("no telephone number is exposed", () => {
    for (const page of ["contacto/index.html", "en/contact/index.html"]) {
      const html = readHtml(page);
      assert.ok(!html.includes("tel:"), `${page} should not expose a telephone link`);
    }
  });
});

describe("Semantic structure - repeated and outbound links", () => {
  test("repeated external links have unique accessible names", () => {
    const names = accessibleNames(readHtml("textos/index.html"), "entry-external-link");
    assert.ok(names.length >= 2, "Textos listing should have repeated external links");
    assert.strictEqual(new Set(names).size, names.length, "Each external link should name its entry");
  });

  test("external links show their full URL and announce a new tab", () => {
    const html = readHtml("textos/azul-quantum/index.html");
    assert.ok(
      html.includes(">https://guadalajara90210.com/"),
      "External link text should be the full URL"
    );
    assert.ok(
      html.includes("(se abre en una pestaña nueva)"),
      "Opening a new tab should be explained to assistive technology"
    );
  });

  test("language switcher declares the target language", () => {
    assert.ok(
      /<a href="\/en\/" hreflang="en" lang="en">/.test(readHtml("index.html")),
      "Spanish page should announce the English switcher target"
    );
    assert.ok(
      /<a href="\/" hreflang="es" lang="es">/.test(readHtml("en/index.html")),
      "English page should announce the Spanish switcher target"
    );
  });
});
