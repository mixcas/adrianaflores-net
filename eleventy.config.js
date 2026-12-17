module.exports = function (eleventyConfig) {
  // Draft feature: entries with draft: true are excluded from production builds
  // but visible in dev mode (when ELEVENTY_ENV is not "production")
  const isProd = process.env.ELEVENTY_ENV === "production";

  const collections = {
    proyectos: "content/proyectos/*.md",
    textos: "content/textos/*.md",
    conferenciasTalleres: "content/conferencias-talleres/*.md",
    prensa: "content/prensa/*.md",
    enProjects: "content/en/projects/*.md",
    enWritings: "content/en/writings/*.md",
    enTalksWorkshops: "content/en/talks-workshops/*.md",
    enPress: "content/en/press/*.md",
  };

  // Filter collections to exclude drafts in production
  for (const [name, glob] of Object.entries(collections)) {
    eleventyConfig.addCollection(name, (api) => {
      const items = api.getFilteredByGlob(glob);
      return isProd ? items.filter(item => !item.data.draft) : items;
    });
  }

  // Expose isProd to templates for conditional rendering
  eleventyConfig.addGlobalData("isProd", isProd);

  // Pages CMS's rich-text editor re-serializes Markdown bodies and escapes
  // punctuation such as underscores (e.g. `Reel\_chopo\_audio.mp4`). That is
  // valid Markdown but Liquid rejects backslash escapes inside tag arguments,
  // so undo the escaping inside Liquid tags before parsing. (If the escape is
  // removed, the tag argument fails Liquid's lexer and the build aborts.)
  eleventyConfig.addPreprocessor("unescape-liquid-arguments", "md", function (data, content) {
    const unescape = (text) => text.replace(/\\([!-/:-@[-`{-~])/g, "$1");
    return content.replace(/\{%[\s\S]*?%\}/g, unescape);
  });

  // A markdown image alone in its paragraph is media, not prose: promote the
  // paragraph to a <figure> so the entry stylesheet gives it the full media
  // width without the prose indent. A linked image counts as standalone too.
  eleventyConfig.amendLibrary("md", (mdLib) => {
    mdLib.core.ruler.after("inline", "standalone-image-figure", (state) => {
      const tokens = state.tokens;
      const holdsOnlyImage = (inline) => {
        const children = inline.children || [];
        if (children.length === 1 && children[0].type === "image") return true;
        return (
          children.length === 3 &&
          children[0].type === "link_open" &&
          children[1].type === "image" &&
          children[2].type === "link_close"
        );
      };

      for (let i = 0; i + 2 < tokens.length; i++) {
        const open = tokens[i];
        const inline = tokens[i + 1];
        const close = tokens[i + 2];
        if (
          open.type === "paragraph_open" &&
          !open.hidden &&
          inline.type === "inline" &&
          close.type === "paragraph_close" &&
          !close.hidden &&
          holdsOnlyImage(inline)
        ) {
          open.tag = "figure";
          open.type = "figure_open";
          close.tag = "figure";
          close.type = "figure_close";
        }
      }
    });
  });

  // Video shortcode for entries that need a video inside their body:
  //   {% video "src", "poster", "autoplay loop muted" %}
  // Controls, playsinline and a metadata preload are always emitted; the
  // optional third argument turns on autoplay, loop and muted.
  eleventyConfig.addShortcode("video", function (src, poster, flags = "") {
    const set = new Set(String(flags).split(/\s+/).filter(Boolean));
    const escapeAttr = (value) =>
      String(value).replace(/&/g, "&amp;").replace(/"/g, "&quot;");
    const attrs = [
      "controls",
      "playsinline",
      'preload="metadata"',
      set.has("autoplay") && "autoplay",
      set.has("loop") && "loop",
      set.has("muted") && "muted",
    ]
      .filter(Boolean)
      .join(" ");

    return `<figure class="entry-video">
  <video ${attrs}${poster ? ` poster="${escapeAttr(poster)}"` : ""}>
    <source src="${escapeAttr(src)}" type="video/mp4">
  </video>
</figure>`;
  });

  eleventyConfig.addPassthroughCopy({ "src/assets": "assets" });
  eleventyConfig.addPassthroughCopy({ "src/uploads": "uploads" });
  eleventyConfig.addPassthroughCopy({ CNAME: "CNAME" });

  return {
    dir: {
      input: "content",
      output: "_site",
      includes: "_includes",
      data: "_data",
    },
  };
};
