# adrianaflores.net

Bilingual (Spanish/English) portfolio for Adriana Flores, built with [Eleventy 3](https://www.11ty.dev/) and edited through [Pages CMS](https://pagescms.org/). Hosted on GitHub Pages at `adrianaflores.net`.

## Local development

Requires Node 20 or newer (CI uses Node 22).

```sh
npm install
npm run dev     # build and serve locally
npm run build   # one-off production build into _site/
```

## Structure

```
content/
├── index.njk                   Home (template only)            → /
├── sobre-mi.md                 About (Spanish)                 → /sobre-mi/
├── contacto.md                 Contact (Spanish)               → /contacto/
├── proyectos/                  Curatorial projects (Spanish)   → /proyectos/<slug>/
├── textos/                     Writings (Spanish)              → /textos/<slug>/
├── conferencias-talleres/      Talks and workshops (Spanish)   → /conferencias-talleres/<slug>/
├── prensa/                     Press (Spanish)                 → /prensa/<slug>/
└── en/
    ├── index.njk               Home (English)                  → /en/
    ├── about.md                About (English)                 → /en/about/
    ├── contact.md              Contact (English)               → /en/contact/
    ├── projects/               Curatorial projects (English)   → /en/projects/<slug>/
    ├── writings/               Writings (English)              → /en/writings/<slug>/
    ├── talks-workshops/        Talks and workshops (English)   → /en/talks-workshops/<slug>/
    └── press/                  Press (English)                 → /en/press/<slug>/
src/uploads/                    Uploaded images                 → /uploads/
.pages.yml                      Pages CMS configuration
.github/workflows/deploy.yml    GitHub Pages deployment
GLOSSARY.md                     Canonical terminology
```

## Editorial model

- Spanish is the default language at `/`; English lives under `/en/`.
- Posts have `title`, `date`, optional `draft`, optional `externalUrl`, `images` (each with `src` and `alt`), and `body` (rich text stored below the front matter). About and Contact have `title`, `images`, and `body`.
- Translation pairs use the same filename stem in both language folders. The section slugs are translated (`/conferencias-talleres/` ↔ `/en/talks-workshops/`).
- `prensa` / `press` holds external articles and interviews *about* Adriana.
- Both home pages are template-only and list every item in the four collections. Layout, styling, and UX are intentionally still to be designed.
- Category index pages set `pageHeading: true` so their frontmatter `title` also renders as a visible `<h1 class="page-title">`. About and Contact set `plainPage: true` so their page title stays in body text rather than becoming a display title.
- Uploaded images are committed to `src/uploads/` and served from `/uploads/`.
- This README and `GLOSSARY.md` are the source of truth for structure and terminology.

## Typography

Two self-hosted families, no third:

- **Marcellus** (Regular 400) — the name, top-bar and sidebar navigation, category labels, the visible category heading, and entry titles.
- **Space Mono** (400/700/italic) — everything else: body copy, dates and metadata, sidebar entry links, captions, buttons, forms, draft labels, and the About/Contact page titles.

Font files and their SIL Open Font License texts live in `src/assets/fonts/` and are served from `/assets/fonts/`. Family stacks and the type scale are defined as CSS custom properties in `src/assets/style.css`; synthetic bold and italic are disabled globally. The root font size is `87.5%`, so `1rem` is `14px` at the browser default and every rem-based size scales with a user's font-size preference.


## Draft entries

Any content entry (across all 8 collections) can be marked as a draft by adding `draft: true` to its frontmatter. Drafts are **completely absent from production builds** — no URL is generated, no listing, no sidebar link.

### How it works

- **Production builds** (`npm run build`, or `ELEVENTY_ENV=production eleventy`): draft entries are filtered out of all collections and their URLs are suppressed. They do not appear anywhere on the built site.
- **Local development** (`npm run dev`): draft entries are visible in listings, the sidebar, and have their own URL. They are clearly marked with:
  - A **[Draft]** / **[Borrador]** label next to the title in listings and on the entry page.
  - A yellow banner at the top of the entry page saying "This is a draft — not published."
  - A `<meta name="robots" content="noindex">` tag to prevent accidental indexing if a dev build is deployed somewhere.
- Each language is independent: a Spanish entry can be a draft while its English mirror is published, and vice versa.
- Pages CMS (`.pages.yml`) exposes the `draft` field as a boolean toggle so editors can set it from the CMS interface.

### Creating a draft

Add `draft: true` to any entry's frontmatter:

```yaml
---
title: "My Work in Progress"
date: 2025-12-01
draft: true
---
```

To publish, either remove the `draft` field or set it to `false`.

## One-time setup (manual steps)

1. **DNS** at your domain registrar:
   - `A` records for `adrianaflores.net` → `185.199.108.153`, `185.199.109.153`, `185.199.110.153`, `185.199.111.153`
   - `CNAME` for `www.adrianaflores.net` → `mixcas.github.io`
2. **GitHub**: in repo Settings → Pages, set Build and deployment → Source to **GitHub Actions**, then set Custom domain to `adrianaflores.net` and enforce HTTPS. The repo's `CNAME` file is copied into the built site automatically.
3. **Pages CMS**: sign in at <https://app.pagescms.org> with GitHub, install the Pages CMS GitHub App on `mixcas/adrianaflores-net`, and open the repository. It reads `.pages.yml` from the selected branch (`main`). Each save becomes a commit; each push triggers the deploy workflow.

The code is pushed to `main`, and GitHub Pages is configured for workflow builds with `adrianaflores.net` as the custom domain. DNS is the remaining step; once it resolves, GitHub issues the HTTPS certificate and HTTPS can be enforced.

## Deployment

`.github/workflows/deploy.yml` runs on pushes to `main`: `npm ci`, `npm run build`, then upload `_site/` and deploy with the official GitHub Pages actions. There is no Eleventy path prefix because the site is served from a custom domain.
