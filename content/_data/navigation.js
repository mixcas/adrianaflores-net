// Navigation structure for both languages
// Each nav item has: label (display text), url (link target), and optionally:
//   - entries: collection name for child entries (renders as sidebar-label + list)
//   - isLabel: boolean, if true uses .sidebar-label class instead of .sidebar-link-category

module.exports = {
  es: [
    { label: "Home", url: "/", mobileOnly: true },
    { label: "Sobre mí", url: "/sobre-mi/", mobileOnly: true },
    { label: "Proyectos Curatoriales", url: "/proyectos/", isLabel: true, entries: "proyectos" },
    { label: "Textos", url: "/textos/" },
    { label: "Conferencias y talleres", url: "/conferencias-talleres/" },
    { label: "Prensa", url: "/prensa/" },
    { label: "Contacto", url: "/contacto/" },
  ],
  en: [
    { label: "Home", url: "/en/", mobileOnly: true },
    { label: "About", url: "/en/about/", mobileOnly: true },
    { label: "Curatorial Projects", url: "/en/projects/", isLabel: true, entries: "enProjects" },
    { label: "Writings", url: "/en/writings/" },
    { label: "Talks & Workshops", url: "/en/talks-workshops/" },
    { label: "Press", url: "/en/press/" },
    { label: "Contact", url: "/en/contact/" },
  ],
  // Language switcher labels
  switchLabels: {
    es: "(english)",
    en: "(español)",
  },
  // Where the switcher links to
  switchUrls: {
    es: "/en/",
    en: "/",
  },
};
