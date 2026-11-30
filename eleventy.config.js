module.exports = function (eleventyConfig) {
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

  for (const [name, glob] of Object.entries(collections)) {
    eleventyConfig.addCollection(name, (api) => api.getFilteredByGlob(glob));
  }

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
