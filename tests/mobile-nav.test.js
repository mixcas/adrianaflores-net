const { test, describe } = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const { siteDir, readHtml, readCss } = require("./helpers");

describe("Mobile Navigation - HTML Structure", () => {
  test("hamburger button exists with correct attributes", () => {
    const html = readHtml("index.html");
    assert.ok(html.includes('<button class="hamburger"'), "Should have hamburger button");
    assert.ok(html.includes('aria-label="Menú"'), "Hamburger should have aria-label");
    assert.ok(html.includes('aria-expanded="false"'), "Hamburger should have aria-expanded=false initially");
  });

  test("menu toggle uses the Phosphor asterisk-simple icon", () => {
    const html = readHtml("index.html");
    const hamburgerMatch = html.match(/<button class="hamburger"[^>]*>([\s\S]*?)<\/button>/);
    assert.ok(hamburgerMatch, "Should find the menu toggle");

    const icon = hamburgerMatch[1];
    assert.ok(icon.includes('viewBox="0 0 256 256"'), "Icon should use Phosphor's viewBox");
    assert.ok(
      icon.includes("M211,103.43l-70.13,28"),
      "Icon path should be Phosphor asterisk-simple"
    );
    assert.ok(icon.includes('aria-hidden="true"'), "Decorative icon should be hidden from AT");
    assert.strictEqual(
      (icon.match(/<span>/g) || []).length,
      0,
      "Old hamburger lines should be removed"
    );
  });

  test("overlay div exists", () => {
    const html = readHtml("index.html");
    assert.ok(html.includes('<div class="sidebar-overlay"'), "Should have overlay div");
    assert.ok(html.includes('id="sidebar-overlay"'), "Overlay should have id");
  });

  test("JavaScript for toggle behavior exists", () => {
    const html = readHtml("index.html");
    assert.ok(html.includes("hamburger.addEventListener"), "Should have hamburger click handler");
    assert.ok(html.includes("overlay.addEventListener"), "Should have overlay click handler");
    assert.ok(html.includes("openMenu"), "Should have openMenu function");
    assert.ok(html.includes("closeMenu"), "Should have closeMenu function");
  });
});

describe("Mobile Navigation - CSS Styles", () => {
  test("hamburger is hidden on desktop", () => {
    const css = readCss();
    // Should have display: none for hamburger in base styles
    assert.ok(css.includes(".hamburger"), "CSS should have hamburger styles");
    // Check that hamburger is hidden by default (desktop)
    const hamburgerMatch = css.match(/\.hamburger\s*{[^}]*display:\s*none[^}]*}/);
    assert.ok(hamburgerMatch, "Hamburger should be hidden by default");
  });

  test("hamburger is visible on mobile with correct positioning", () => {
    const css = readCss();
    // Should have mobile styles
    assert.ok(css.includes("@media (max-width: 768px)"), "Should have mobile media query");
    
    // Extract mobile styles section
    const mobileSection = css.substring(css.indexOf("@media (max-width: 768px)"));
    
    // Check the toggle is visible and positioned
    const hamburgerRule = mobileSection.match(/\.hamburger\s*{[^}]*}/);
    assert.ok(hamburgerRule, "Should have a mobile .hamburger rule");
    assert.ok(
      /display:\s*grid/.test(hamburgerRule[0]),
      "Menu toggle should be visible on mobile"
    );
    assert.ok(mobileSection.includes("position: fixed") && mobileSection.includes("bottom:"), 
      "Hamburger should be fixed positioned");
    assert.ok(mobileSection.includes("right:"), 
      "Hamburger should be positioned on the right");
  });

  test("top bar is hidden on mobile", () => {
    const css = readCss();
    const mobileSection = css.substring(css.indexOf("@media (max-width: 768px)"));
    
    // Top bar should be hidden on mobile
    assert.ok(mobileSection.includes(".top-bar") && mobileSection.includes("display: none"), 
      "Top bar should be hidden on mobile");
  });

  test("sidebar takes the full width on mobile", () => {
    const css = readCss();
    const mobileSection = css.substring(css.indexOf("@media (max-width: 768px)"));
    const sidebarRule = mobileSection.match(/\.sidebar\s*{[^}]*}/);

    assert.ok(sidebarRule, "Should have a mobile .sidebar rule");
    assert.ok(/width:\s*100%/.test(sidebarRule[0]), "Drawer should be full width");
    assert.ok(!/max-width:\s*300px/.test(sidebarRule[0]), "Drawer should not be capped at 300px");
  });

  test("sidebar uses transform-based animation on mobile", () => {
    const css = readCss();
    const mobileSection = css.substring(css.indexOf("@media (max-width: 768px)"));
    
    // Should use transform instead of left property for animation
    assert.ok(mobileSection.includes("transform:"), "Should use transform for animation");
    assert.ok(mobileSection.includes("translateX"), "Should use translateX for sliding");
    assert.ok(mobileSection.includes("transition:"), "Should have transition for smooth animation");
  });

  test("sidebar is positioned off-screen by default on mobile", () => {
    const css = readCss();
    const mobileSection = css.substring(css.indexOf("@media (max-width: 768px)"));
    
    // Should be positioned off-screen initially
    assert.ok(
      mobileSection.includes("translateX(-100%)") || mobileSection.includes("left: -100%"),
      "Sidebar should be off-screen by default"
    );
  });

  test("sidebar slides in when open class is added", () => {
    const css = readCss();
    const mobileSection = css.substring(css.indexOf("@media (max-width: 768px)"));
    
    // Should have .sidebar.open styles
    assert.ok(mobileSection.includes(".sidebar.open"), "Should have .sidebar.open styles");
    // Should slide in (transform: translateX(0) or left: 0)
    assert.ok(
      mobileSection.includes("translateX(0)") || mobileSection.includes("left: 0"),
      "Sidebar should slide in when open"
    );
  });

  test("overlay is semi-transparent and covers viewport", () => {
    const css = readCss();
    const mobileSection = css.substring(css.indexOf("@media (max-width: 768px)"));
    
    // Overlay should be fixed and cover viewport
    assert.ok(mobileSection.includes(".sidebar-overlay"), "Should have overlay styles");
    assert.ok(mobileSection.includes("position: fixed"), "Overlay should be fixed positioned");
    assert.ok(mobileSection.includes("rgba(0, 0, 0"), "Overlay should have semi-transparent background");
  });

  test("overlay is hidden by default and visible when open", () => {
    const css = readCss();
    const mobileSection = css.substring(css.indexOf("@media (max-width: 768px)"));
    
    // Should have opacity: 0 and pointer-events: none by default
    assert.ok(mobileSection.includes("opacity: 0"), "Overlay should be transparent by default");
    assert.ok(mobileSection.includes("pointer-events: none"), "Overlay should not receive clicks by default");
    
    // Should have .sidebar-overlay.open styles
    assert.ok(mobileSection.includes(".sidebar-overlay.open"), "Should have .sidebar-overlay.open styles");
    assert.ok(mobileSection.includes("opacity: 1"), "Overlay should be visible when open");
    assert.ok(mobileSection.includes("pointer-events: auto"), "Overlay should receive clicks when open");
  });
});

describe("Mobile Navigation - Home/About placement", () => {
  test("Home and About are marked as mobile-only sidebar sections", () => {
    const html = readHtml("index.html");
    const sidebarMatch = html.match(/<nav class="sidebar"[^>]*>([\s\S]*?)<\/nav>/);
    assert.ok(sidebarMatch, "Should find sidebar");

    const sections = [...sidebarMatch[1].matchAll(/<div class="sidebar-section([^"]*)">([\s\S]*?)<\/div>/g)];
    const mobileOnly = sections.filter(([, classes]) => classes.includes("sidebar-mobile-only"));

    assert.strictEqual(mobileOnly.length, 2, "Home and Sobre mí should be mobile-only");
    assert.ok(mobileOnly[0][2].includes('href="/"'), "First mobile-only section should be Home");
    assert.ok(mobileOnly[1][2].includes('href="/sobre-mi/"'), "Second mobile-only section should be Sobre mí");
  });

  test("mobile-only sidebar sections are hidden on desktop and shown on mobile", () => {
    const css = readCss();

    assert.ok(
      /\.sidebar-mobile-only\s*{[^}]*display:\s*none[^}]*}/.test(css),
      "Mobile-only sections should be hidden by default"
    );

    const mobileSection = css.substring(css.indexOf("@media (max-width: 768px)"));
    assert.ok(
      mobileSection.includes(".sidebar-mobile-only") && mobileSection.includes("display: block"),
      "Mobile-only sections should be visible on mobile"
    );
  });
});

describe("Mobile Navigation - Drawer Content Order", () => {
  test("drawer contains Home link", () => {
    const html = readHtml("index.html");
    const sidebarMatch = html.match(/<nav class="sidebar"[^>]*>([\s\S]*?)<\/nav>/);
    assert.ok(sidebarMatch, "Should find sidebar");
    const sidebarContent = sidebarMatch[1];
    
    assert.ok(sidebarContent.includes('href="/"'), "Sidebar should have Home link");
    assert.ok(sidebarContent.includes("Home"), "Sidebar should have Home text");
  });

  test("drawer contains Sobre mí link", () => {
    const html = readHtml("index.html");
    const sidebarMatch = html.match(/<nav class="sidebar"[^>]*>([\s\S]*?)<\/nav>/);
    assert.ok(sidebarMatch, "Should find sidebar");
    const sidebarContent = sidebarMatch[1];
    
    assert.ok(sidebarContent.includes('href="/sobre-mi/"'), "Sidebar should have Sobre mí link");
    assert.ok(sidebarContent.includes("Sobre mí"), "Sidebar should have Sobre mí text");
  });

  test("drawer navigation items are in correct order", () => {
    const html = readHtml("index.html");
    const sidebarMatch = html.match(/<nav class="sidebar"[^>]*>([\s\S]*?)<\/nav>/);
    assert.ok(sidebarMatch, "Should find sidebar");
    const sidebarContent = sidebarMatch[1];
    
    // Extract positions of each navigation item
    const homePos = sidebarContent.indexOf('href="/"');
    const sobreMiPos = sidebarContent.indexOf('href="/sobre-mi/"');
    const proyectosPos = sidebarContent.indexOf('href="/proyectos/"');
    const textosPos = sidebarContent.indexOf('href="/textos/"');
    const conferenciasPos = sidebarContent.indexOf('href="/conferencias-talleres/"');
    const prensaPos = sidebarContent.indexOf('href="/prensa/"');
    const contactoPos = sidebarContent.indexOf('href="/contacto/"');
    
    // Verify order: Home < Sobre mí < Proyectos < Textos < Conferencias < Prensa < Contacto
    assert.ok(homePos < sobreMiPos, "Home should come before Sobre mí");
    assert.ok(sobreMiPos < proyectosPos, "Sobre mí should come before Proyectos");
    assert.ok(proyectosPos < textosPos, "Proyectos should come before Textos");
    assert.ok(textosPos < conferenciasPos, "Textos should come before Conferencias");
    assert.ok(conferenciasPos < prensaPos, "Conferencias should come before Prensa");
    assert.ok(prensaPos < contactoPos, "Prensa should come before Contacto");
  });
});

describe("Mobile Navigation - Build", () => {
  test("site builds without errors", () => {
    assert.ok(fs.existsSync(siteDir), "_site directory should exist");
    assert.ok(fs.existsSync(path.join(siteDir, "index.html")), "index.html should exist");
    assert.ok(fs.existsSync(path.join(siteDir, "assets", "style.css")), "style.css should exist");
  });
});
