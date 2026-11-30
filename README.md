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
CV_Adriana_Flores.md            Full CV (source for About/Contact)
```

## Editorial model

- Spanish is the default language at `/`; English lives under `/en/`.
- Posts have `title`, `date`, optional `externalUrl`, `images` (each with `src` and `alt`), and `body` (rich text stored below the front matter). About and Contact have `title`, `images`, and `body`.
- Translation pairs use the same filename stem in both language folders. The section slugs are translated (`/conferencias-talleres/` ↔ `/en/talks-workshops/`).
- `prensa` / `press` holds external articles and interviews *about* Adriana.
- Both home pages are template-only and list every item in the four collections. Layout, styling, and UX are intentionally still to be designed.
- Uploaded images are committed to `src/uploads/` and served from `/uploads/`.
- About and Contact text is seeded from `CV_Adriana_Flores.md`, which remains the full CV reference. This README and `GLOSSARY.md` are the source of truth for structure and terminology.

## One-time setup (manual steps)

1. **DNS** at your domain registrar:
   - `A` records for `adrianaflores.net` → `185.199.108.153`, `185.199.109.153`, `185.199.110.153`, `185.199.111.153`
   - `CNAME` for `www.adrianaflores.net` → `mixcas.github.io`
2. **GitHub**: in repo Settings → Pages, set Build and deployment → Source to **GitHub Actions**, then set Custom domain to `adrianaflores.net` and enforce HTTPS. The repo's `CNAME` file is copied into the built site automatically.
3. **Pages CMS**: sign in at <https://app.pagescms.org> with GitHub, install the Pages CMS GitHub App on `mixcas/adrianaflores-net`, and open the repository. It reads `.pages.yml` from the selected branch (`main`). Each save becomes a commit; each push triggers the deploy workflow.

Once those steps are done, push the initial commit with `git push -u origin main`.

## Deployment

`.github/workflows/deploy.yml` runs on pushes to `main`: `npm ci`, `npm run build`, then upload `_site/` and deploy with the official GitHub Pages actions. There is no Eleventy path prefix because the site is served from a custom domain.
