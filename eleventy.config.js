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
    return content.replace(/\{%[\s\S]*?%\}|\{\{[\s\S]*?\}\}/g, unescape);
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
