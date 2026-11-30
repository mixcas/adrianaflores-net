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
