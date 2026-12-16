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
├── content.json                Default `layout: entry` for content templates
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
- Entry pages get their `layout: entry` from `content/content.json` (template front matter can still override it). Don't rely on per-file `layout` fields: Pages CMS rewrites frontmatter from the fields declared in `.pages.yml` and drops undeclared keys.
- Pages CMS's rich-text editor escapes Markdown punctuation such as underscores in body text (`Reel\_chopo\_audio.mp4`). The Markdown preprocessor in `eleventy.config.js` strips those escapes inside Liquid tags (`{% ... %}`) before parsing, so shortcodes like `{% video ... %}` keep working after a CMS save.
- Translation pairs use the same filename stem in both language folders. The section slugs are translated (`/conferencias-talleres/` ↔ `/en/talks-workshops/`).
- `prensa` / `press` holds external articles and interviews *about* Adriana.
- Both home pages are template-only and list every item in the four collections. They also carry the site's only motion, the decorative homepage flock described below; interior pages stay still.
- Category index pages set `pageHeading: true` so their frontmatter `title` also renders as a visible `<h1 class="page-title">`. In those listings each entry title is an `<h2 class="entry-title">`; on a single entry page the title stays the page's `<h1>`.
- Uploaded images are committed to `src/uploads/` and served from `/uploads/`. Curatorial project media lives under `src/uploads/proyectos/<slug>/`, where an entry's gallery images, videos and dossier PDFs sit together.
- A project body can embed a video with `{% video "src", "poster", "autoplay loop muted" %}`. The shortcode always emits `controls`, `playsinline` and `preload="metadata"`; the optional third argument enables `autoplay`, `loop` and `muted`. Videos render where the tag appears in the body, which is before the `images` gallery.
- This README and `GLOSSARY.md` are the source of truth for structure and terminology.

## Typography

Two self-hosted families, no third:

- **Marcellus** (Regular 400) — the name, top-bar and sidebar navigation, category labels, the visible category heading, and every entry/page title, including About and Contact.
- **Nunito Sans** (variable 200–1000, roman + italic) — everything else: body copy, dates and metadata, sidebar entry links, captions, buttons, forms, and draft labels.

Font files and their SIL Open Font License texts live in `src/assets/fonts/` and are served from `/assets/fonts/`. Family stacks and the type scale are defined as CSS custom properties in `src/assets/style.css`; synthetic bold and italic are disabled globally. The root font size is `100%`, so `1rem` is `16px` at the browser default and every rem-based size scales with a user's font-size preference. Code, preformatted text, keyboard keys and samples use the system monospace stack; monospace is not used as a UI face.

Sizes come from a single modular scale: a **16px base multiplied by 1.414** (Augmented Fourth). Body copy sits at 16px (step 0), the wordmark and sidebar labels at 23px (step +1), entry titles between 31–45px (step +3), and page titles plus the home hero between 39–64px (step +4). The heading steps tighten to a 1.25 ratio on mobile and open up to 1.414 on desktop via `clamp()`, while body copy and labels stay fixed. Metadata uses the 16px body size and is separated by weight and colour rather than a smaller size, so nothing on the site falls below 16px. Body copy is capped at a ~50ch measure (roughly 70 characters in Nunito Sans); headings use `text-wrap: balance` and running text `text-wrap: pretty`.

## Theme

The site has a light and a dark theme. The first visit starts on the dark theme; the half-tilted circle toggle beside the language switcher stores an explicit choice in `localStorage`. An inline script in the base layout applies the theme before the stylesheet loads, so the first paint is already in the right colour scheme.

Colour roles are CSS custom properties (`--color-bg`, `--color-ink`, `--color-link`, …) defined at the top of `src/assets/style.css`. The `:root[data-theme="dark"]` block only restates those tokens; components should reference the tokens rather than raw colour values.

## Homepage flock

Both homepages (`/` and `/en/`) carry a live murmuration of tiny ink-coloured cells. It is a fixed, full-viewport, `aria-hidden` canvas layer painted above the page ground and behind all text; it takes no pointer input and does not affect layout. Interior pages are unchanged and load none of its scripts.

- `src/assets/flock-core.js` is the DOM-free simulation: a seeded, three-dimensional cloud of cells with separation, alignment, cohesion, turbulence, depth perspective and a one-shot density governor. It flows freely behind the whole page, including the name and navigation, rather than steering around them. It allocates its state arrays once at the initial density, so the frame loop does not allocate.
- `src/assets/flock.js` mounts and draws the canvas, caps the device pixel ratio at 2, reads the live `--color-ink` token for the sprite, and handles visibility, theme changes, live reduced-motion changes and the pause control.
- The quiet pause button beside the theme toggle starts hidden and is revealed only while the flock is running and the tab is visible. It exposes `aria-pressed`, is labelled in the page's language, and stores its choice under `flock-paused` in `localStorage`, following the theme preference's storage pattern.
- Visitors who prefer reduced motion never see the animation or the control; the stylesheet hides both before any script runs, and a live preference change tears the animation down or rebuilds it. With JavaScript disabled the homepage keeps today's still layout.
- There is no new dependency, bundler or build step: both scripts are plain browser scripts served as-is from `src/assets/`.

### Tuning the feel

Every tuning value lives in `FlockCore.defaults` at the top of `src/assets/flock-core.js`. The controls worth trying first:

- **Cloud shape:** `cloudRadius`, `cloudDepth`, `cloudSpring`, `cloudSwirl`, `anchorWanderX`, `anchorWanderY`, `migrationWeight`, `mobileCloudScale`. A larger radius, a softer spring or more anchor wander gives the flock more room; `cloudSwirl` makes it wheel. `mobileCloudScale` (currently `2`) enlarges the cloud on small screens.
- **Turbulence:** `turbulence` (force), `turbulenceScale` (spatial frequency; lower makes broader swirls) and `turbulenceSpeed` (temporal frequency). Raise `turbulence` for a wilder flock.
- **Flocking:** `perception`, `separation`, `separationWeight`, `alignmentWeight`, `cohesionWeight`, `maxNeighbours`. Lower cohesion and alignment let local motion dominate.
- **Speed and depth:** `cruiseSpeed`, `maxSpeed`, `maxForce`, `migrationWeight`, `depthDrift`, `depth`, `camera`.
- **Density and look:** `countDesktop`, `countSmall`, `cellSize`, `sizeMin`, `alphaMin`, `edgeFeather`, plus the governor values.
- **Containment:** `boundaryMargin` and `boundarySpring` control how firmly the flock turns back from the viewport edge.

A **live tuning panel** is kept in the code for future tuning but is currently disabled: its script tag is commented out in `content/_includes/base.njk`, so it is completely absent from the UI. The panel code lives in `src/assets/flock-panel.js`, with its additive `.flock-tune*` styles at the end of `src/assets/style.css`. Uncomment the script tag to bring the bottom-left panel back; its sliders and number inputs write straight to `FlockCore.defaults`, and cached values (density, depth, camera, perception) trigger a rebuild.

The feature's transfer weight is enforced by `tests/flock.test.js`, which gzips the built flock scripts and `style.css` together and fails above 20 KB. At the time of writing the total is about 19 KB gzipped, which is the size GitHub Pages transfers. The core behaviour is covered by the `tests/flock-*.test.js` files, run by the existing Node test runner with fixed seeds and no browser.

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
