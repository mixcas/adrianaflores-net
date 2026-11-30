// Computed data for conditional permalink suppression
// Draft entries (draft: true) are excluded from production builds
module.exports = {
  permalink: (data) => {
    const isProd = process.env.ELEVENTY_ENV === "production";
    if (isProd && data.draft) {
      return false; // Suppress URL generation
    }
    return data.permalink; // Use existing permalink or default
  },
};
