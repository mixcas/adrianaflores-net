const fs = require("node:fs");
const path = require("node:path");

const siteDir = path.join(__dirname, "..", "_site");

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
};
