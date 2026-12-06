const fs = require("node:fs");
const path = require("node:path");

const siteDir = path.join(__dirname, "..", "_site");

const FlockCore = require(
  path.join(__dirname, "..", "src", "assets", "flock-core.js")
);

function readHtml(filePath) {
  return fs.readFileSync(path.join(siteDir, filePath), "utf-8");
}

function extractBetween(html, startTag, endTag) {
  // Callers pass a literal opening tag. Match its prefix and skip to the end
  // of the tag so added attributes (id, tabindex, aria-*) don't break lookup.
  const startMarker = startTag.endsWith(">") ? startTag.slice(0, -1) : startTag;
  const startIdx = html.indexOf(startMarker);
  if (startIdx === -1) return "";
  const tagEndIdx = html.indexOf(">", startIdx + startMarker.length);
  if (tagEndIdx === -1) return "";
  const endIdx = html.indexOf(endTag, tagEndIdx + 1);
  if (endIdx === -1) return "";
  return html.substring(tagEndIdx + 1, endIdx);
}

function readCss() {
  return fs.readFileSync(path.join(siteDir, "assets", "style.css"), "utf-8");
}

function fileExists(filePath) {
  return fs.existsSync(path.join(siteDir, filePath));
}

function getSidebar(html) {
  const match = html.match(/<nav class="sidebar"[^>]*>[\s\S]*?<\/nav>/);
  return match ? match[0] : "";
}

function getSidebarContent(html) {
  const match = html.match(/<nav class="sidebar"[^>]*>([\s\S]*?)<\/nav>/);
  return match ? match[1] : "";
}

function getTopBar(html) {
  return extractBetween(html, '<header class="top-bar">', "</header>");
}

function getContentArea(html) {
  return extractBetween(html, '<main class="content-area">', "</main>");
}

function readAsset(file) {
  return fs.readFileSync(path.join(siteDir, "assets", file), "utf-8");
}

// Collect every declaration block whose selector list includes the exact
// selector, including grouped rules such as ".theme-toggle, .flock-pause".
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

// Return the bodies of every at-rule block that starts with the given query.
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

function positions(simulation) {
  const cells = [];
  simulation.eachPosition((x, y) => cells.push([x, y]));
  return cells;
}

// A parameterised simulation factory: pass any FlockCore.create option plus a
// warm-up length (seconds), and get a warmed, seeded run back.
function makeSimulation(options = {}) {
  const { warmUpSeconds = 1, ...createOptions } = options;
  const simulation = FlockCore.create({
    seed: 1,
    width: 1000,
    height: 700,
    count: 400,
    ...createOptions,
  });
  if (warmUpSeconds > 0) simulation.warmUp(warmUpSeconds);
  return simulation;
}

module.exports = {
  siteDir,
  readHtml,
  extractBetween,
  readCss,
  fileExists,
  getSidebar,
  getSidebarContent,
  getTopBar,
  getContentArea,
  readAsset,
  declarationsFor,
  mediaBlock,
  positions,
  makeSimulation,
};
