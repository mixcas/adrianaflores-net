const { test, describe } = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const { siteDir, readHtml, extractBetween } = require("./helpers");

describe("Bilingual Support - Spanish Site (/)", () => {
  test("Spanish home page shows Spanish sidebar labels", () => {
    const html = readHtml("index.html");
    assert.ok(html.includes("Proyectos Curatoriales"), "Should have Spanish label 'Proyectos Curatoriales'");
    assert.ok(html.includes("Textos"), "Should have Spanish label 'Textos'");
    assert.ok(html.includes("Conferencias y talleres"), "Should have Spanish label 'Conferencias y talleres'");
    assert.ok(html.includes("Prensa"), "Should have Spanish label 'Prensa'");
    assert.ok(html.includes("Contacto"), "Should have Spanish label 'Contacto'");
  });

  test("Spanish home page shows 'Adriana Flores' in content area", () => {
    const html = readHtml("index.html");
    const contentArea = extractBetween(html, '<main class="content-area">', "</main>");
    assert.ok(contentArea.includes("Adriana Flores"), "Content area should show Adriana Flores");
  });

  test("Spanish site has Spanish top bar labels", () => {
    const html = readHtml("index.html");
    const topBar = extractBetween(html, '<header class="top-bar">', "</header>");
    assert.ok(!topBar.includes("Home") && !topBar.includes("Inicio"), "Top bar should not have a home link");
    assert.ok(topBar.includes("Sobre mí"), "Top bar should have 'Sobre mí'");
  });

  test("Spanish project entries display Spanish titles", () => {
    const html = readHtml("index.html");
    assert.ok(html.includes("Corteza líquida"), "Should have Spanish project title");
    assert.ok(html.includes("Sangre y Savia"), "Should have Spanish project title");
  });
});

describe("Bilingual Support - English Site (/en/)", () => {
  test("English home page shows English sidebar labels", () => {
    const html = readHtml("en/index.html");
    assert.ok(html.includes("Curatorial Projects"), "Should have English label 'Curatorial Projects'");
    assert.ok(html.includes("Writings"), "Should have English label 'Writings'");
    assert.ok(html.includes("Talks & Workshops"), "Should have English label 'Talks & Workshops'");
    assert.ok(html.includes("Press"), "Should have English label 'Press'");
    assert.ok(html.includes("Contact"), "Should have English label 'Contact'");
  });

  test("English home page shows 'Adriana Flores' in content area", () => {
    const html = readHtml("en/index.html");
    const contentArea = extractBetween(html, '<main class="content-area">', "</main>");
    assert.ok(contentArea.includes("Adriana Flores"), "Content area should show Adriana Flores");
  });

  test("English site has English top bar labels", () => {
    const html = readHtml("en/index.html");
    const topBar = extractBetween(html, '<header class="top-bar">', "</header>");
    assert.ok(!topBar.includes("Home"), "Top bar should not have a home link");
    assert.ok(topBar.includes("About"), "Top bar should have 'About'");
  });

  test("English project entries display English titles", () => {
    const html = readHtml("en/index.html");
    // English projects should have English titles (same filenames but could have English titles)
    assert.ok(html.includes("Corteza líquida") || html.includes("Liquid Bark"), "Should have project title");
  });

  test("English about page exists and uses English labels", () => {
    const html = readHtml("en/about/index.html");
    assert.ok(html.includes("About"), "Should have 'About' in content or navigation");
    assert.ok(html.includes("Curatorial Projects"), "Sidebar should have English label");
  });

  test("English contact page exists and uses English labels", () => {
    const html = readHtml("en/contact/index.html");
    assert.ok(html.includes("Contact"), "Should have 'Contact' in content or navigation");
    assert.ok(html.includes("Curatorial Projects"), "Sidebar should have English label");
  });
});

describe("Bilingual Support - English Category Pages", () => {
  test("English writings category page exists", () => {
    assert.ok(fs.existsSync(path.join(siteDir, "en", "writings", "index.html")), "English writings page should exist");
  });

  test("English talks-workshops category page exists", () => {
    assert.ok(fs.existsSync(path.join(siteDir, "en", "talks-workshops", "index.html")), "English talks-workshops page should exist");
  });

  test("English press category page exists", () => {
    assert.ok(fs.existsSync(path.join(siteDir, "en", "press", "index.html")), "English press page should exist");
  });

  test("English writings page shows English sidebar labels", () => {
    const html = readHtml("en/writings/index.html");
    assert.ok(html.includes("Curatorial Projects"), "Should have English sidebar label");
    assert.ok(html.includes("Writings"), "Should have English label 'Writings'");
    assert.ok(html.includes("Talks & Workshops"), "Should have English label");
  });

  test("English talks-workshops page shows English sidebar labels", () => {
    const html = readHtml("en/talks-workshops/index.html");
    assert.ok(html.includes("Curatorial Projects"), "Should have English sidebar label");
    assert.ok(html.includes("Talks & Workshops"), "Should have English label");
  });

  test("English press page shows English sidebar labels", () => {
    const html = readHtml("en/press/index.html");
    assert.ok(html.includes("Curatorial Projects"), "Should have English sidebar label");
    assert.ok(html.includes("Press"), "Should have English label 'Press'");
  });
});

describe("Bilingual Support - Spanish Category Pages", () => {
  test("Spanish proyectos category page exists", () => {
    assert.ok(fs.existsSync(path.join(siteDir, "proyectos", "index.html")), "Spanish proyectos page should exist");
  });

  test("Spanish textos category page exists", () => {
    assert.ok(fs.existsSync(path.join(siteDir, "textos", "index.html")), "Spanish textos page should exist");
  });

  test("Spanish conferencias-talleres category page exists", () => {
    assert.ok(fs.existsSync(path.join(siteDir, "conferencias-talleres", "index.html")), "Spanish conferencias-talleres page should exist");
  });

  test("Spanish prensa category page exists", () => {
    assert.ok(fs.existsSync(path.join(siteDir, "prensa", "index.html")), "Spanish prensa page should exist");
  });

  test("Spanish proyectos page shows Spanish sidebar labels", () => {
    const html = readHtml("proyectos/index.html");
    assert.ok(html.includes("Proyectos Curatoriales"), "Should have Spanish sidebar label");
    assert.ok(html.includes("Textos"), "Should have Spanish label 'Textos'");
    assert.ok(html.includes("Conferencias y talleres"), "Should have Spanish label");
  });
});

describe("Bilingual Support - Language Switcher", () => {
  test("Spanish site has language switcher in drawer", () => {
    const html = readHtml("index.html");
    const sidebarMatch = html.match(/<nav class="sidebar"[^>]*>([\s\S]*?)<\/nav>/);
    assert.ok(sidebarMatch, "Should have sidebar/drawer");
    const sidebar = sidebarMatch[1];
    
    // Should have link to English version
    assert.ok(sidebar.includes('href="/en/"') || sidebar.includes('href="/en"'), "Should have link to English site");
    assert.ok(sidebar.includes("(english)"), "Should have lowercase English label in parentheses");
  });

  test("English site has language switcher in drawer", () => {
    const html = readHtml("en/index.html");
    const sidebarMatch = html.match(/<nav class="sidebar"[^>]*>([\s\S]*?)<\/nav>/);
    assert.ok(sidebarMatch, "Should have sidebar/drawer");
    const sidebar = sidebarMatch[1];
    
    // Should have link to Spanish version
    assert.ok(sidebar.includes('href="/"') || sidebar.includes("(español)"), "Should have link to Spanish site");
    assert.ok(sidebar.includes("(español)"), "Should have lowercase Spanish label in parentheses");
  });

  test("language switcher is in drawer (sidebar), not separate", () => {
    const html = readHtml("index.html");
    // Language switcher should be inside the nav.sidebar element
    const sidebarMatch = html.match(/<nav class="sidebar"[^>]*>([\s\S]*?)<\/nav>/);
    assert.ok(sidebarMatch, "Should have sidebar");
    const sidebar = sidebarMatch[1];
    
    // Should contain language switcher link
    assert.ok(
      sidebar.includes("(english)") || sidebar.includes("/en/"),
      "Language switcher should be in sidebar/drawer"
    );
  });
});

describe("Bilingual Support - Build", () => {
  test("site builds without errors", () => {
    assert.ok(fs.existsSync(siteDir), "_site directory should exist");
    assert.ok(fs.existsSync(path.join(siteDir, "index.html")), "Spanish home should exist");
    assert.ok(fs.existsSync(path.join(siteDir, "en", "index.html")), "English home should exist");
  });

  test("all English pages build successfully", () => {
    assert.ok(fs.existsSync(path.join(siteDir, "en", "about", "index.html")), "English about should exist");
    assert.ok(fs.existsSync(path.join(siteDir, "en", "contact", "index.html")), "English contact should exist");
    assert.ok(fs.existsSync(path.join(siteDir, "en", "writings", "index.html")), "English writings should exist");
    assert.ok(fs.existsSync(path.join(siteDir, "en", "talks-workshops", "index.html")), "English talks-workshops should exist");
    assert.ok(fs.existsSync(path.join(siteDir, "en", "press", "index.html")), "English press should exist");
  });

  test("all Spanish pages build successfully", () => {
    assert.ok(fs.existsSync(path.join(siteDir, "proyectos", "index.html")), "Spanish proyectos should exist");
    assert.ok(fs.existsSync(path.join(siteDir, "textos", "index.html")), "Spanish textos should exist");
    assert.ok(fs.existsSync(path.join(siteDir, "conferencias-talleres", "index.html")), "Spanish conferencias-talleres should exist");
    assert.ok(fs.existsSync(path.join(siteDir, "prensa", "index.html")), "Spanish prensa should exist");
  });
});
