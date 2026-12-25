# Roadmap and Working Notes

## Where the project stands

- All 29 routes are migrated to the generated static frontend in `site-next/`
  (`generator/pages/*.json` + `*.body.html`).
- The site is fully static and deployed with Caddy `file_server`
  (`deploy/Caddyfile.site-next`); no backend runtime is required.
- Checks: `python3 tools/check_site_next.py` (pages, metadata, assets, links,
  forbidden markup).

## Planned workstreams

### A. Content edits and fixes

- Text, link and data corrections in `generator/pages/<slug>.body.html` +
  `<slug>.json`, then rebuild and run checks.
- Keep page content Russian; docs are English.

### B. Frontend polish

- Layout/visual refinements in `site-next/assets/css/base.css`,
  `theme-journal*.css` and per-page CSS in `site-next/assets/css/pages/`.
- Shared components: navigation dropdowns, page heroes, cards, author blocks,
  lightbox, formulas.
- Prototypes in `prototypes/` are frozen references (`field-journal`,
  `dark-observatory`, `game-codex`) and are not connected to `site-next/`.

### C. Performance and assets

- WebP compression for heavy images/GIFs; responsive image variants where
  beneficial; keep local fonts/icons/KaTeX bundled.
- Keep `/assets/*` cacheable via Caddy headers (`Cache-Control` in
  `deploy/Caddyfile.site-next`).

### D. Deployment and operations

- Deploy = copy `site-next/` to the Caddy web root; reload Caddy.
- Change the domain via `deploy/set-domain.sh <domain>` (updates
  `generator/site.json`, `site-next/` metadata and
  `deploy/Caddyfile.site-next`).
- Optional later: CI running `python3 tools/check_site_next.py` on push /
  pull requests, deploy automation, cache-busting hashed asset names.

### E. SEO and metadata

- `meta robots=nofollow` is currently kept on all pages; enabling indexing
  (`index,follow`) is a deliberate future decision (template + sitemap).
- Review titles/descriptions and social preview images (`og:image`) per page.

## Conventions

- Edit generator sources in `generator/pages/`, rebuild with
  `python3 generator/build.py [<slug>]`; do not hand-edit generated HTML for
  content changes.
- Root-relative clean URLs (`/slug`), assets under `/assets/...`.
- No runtime backend, database, external CDN, trackers or legacy Tilda
  markup/assets.
- Check light/dark themes and desktop/mobile widths after UI changes.

## Definition of done for a change

- `python3 generator/build.py` succeeds; `python3 tools/check_site_next.py`
  reports 0 problems / 0 warnings.
- Touched pages render without console errors or overflow on desktop and
  mobile, in both themes.
- Docs updated if behavior/commands changed.
