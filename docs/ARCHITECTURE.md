# Architecture

## 1. What the project is

UFO Database is a static Russian-language reference site for *Final Fantasy XIV*
(29 routes: home + 28 content pages). The active frontend is generated into
`site-next/` from sources in `generator/` and served as plain static files by
Caddy. No runtime backend, database, build step or external CDN is used.

## 2. Stack

| Layer | What | Notes |
| --- | --- | --- |
| Generator | Python 3 (standard library only) | `generator/build.py` + layouts + `generator/pages/` |
| Frontend | Static HTML / CSS / vanilla JS | `site-next/`, local fonts/icons/KaTeX; Three.js bundle for home hero |
| Web server | Caddy | `deploy/Caddyfile.site-next` (`file_server`, cache headers, security headers) |
| Checks | Python script | `tools/check_site_next.py` (metadata, assets, forbidden markup) |
| Deploy | Copy `site-next/` to web root | no build on server |

## 3. Repository layout

```text
.
├── generator/
│   ├── build.py               Static builder (renders pages into site-next/)
│   ├── template.html          Shared shell: head, header, nav, footer, scripts
│   ├── site.json              Brand, domain, full navigation, footer copy
│   ├── icons.json             Inline SVG line icons (Lucide)
│   ├── layouts/               guide.html, hub.html, home.html
│   ├── pages/                 <slug>.json (meta/hero/nav) + <slug>.body.html (content)
│   ├── home-scene/            Three.js sources for the home hero (bundled JS)
│   └── README.md
├── site-next/                 Generated static output committed to the repo
│   ├── index.html, <slug>/index.html (29 routes)
│   ├── assets/css, assets/js, assets/fonts, assets/icons, assets/katex, assets/media
│   ├── robots.txt, sitemap.xml
│   └── README.md, MIGRATION_NOTES.md
├── prototypes/                Frozen design prototypes (not used by site-next/)
├── deploy/
│   ├── Caddyfile.site-next    Active static Caddy block
│   └── set-domain.sh          Domain rewriter
├── docs/                      Architecture, content guide, page inventory, roadmap
├── tools/
│   ├── check_site_next.py     Consistency checks for site-next/
│   └── import-report.txt      Historical one-time Tilda import report
├── README.md, LICENSE
```

## 4. Build flow

1. Page metadata and content live in `generator/pages/<slug>.json` and
   `generator/pages/<slug>.body.html`; shared shell in `generator/template.html`;
   global navigation/domain in `generator/site.json`; layouts in `generator/layouts/`.
2. `python3 generator/build.py` renders all pages, `python3 generator/build.py <slug>`
   renders one. Output: `site-next/index.html` (home) and
   `site-next/<slug>/index.html` (clean URLs), plus `robots.txt` and
   `sitemap.xml`.
3. The builder derives tables of contents from `<section id="...">` + `<h2>`,
   checks quick-link/footer anchors, rejects duplicate ids and unresolved
   `${...}` placeholders, and writes only inside the project root.
4. `python3 tools/check_site_next.py` validates metadata, local asset
   references, internal links and forbidden legacy markup.

## 5. Site pages and assets

- 29 routes; content is Russian, docs are English.
- Shared CSS: `site-next/assets/css/base.css`, `theme-journal.css`,
  `theme-journal-dark.css`, `fonts.css`; per-page CSS in
  `site-next/assets/css/pages/<slug>.css`; scripts in `site-next/assets/js/`
  (`page.js`, `math.js`, `home-scene.bundle.js`).
- Page media: `site-next/assets/media/<slug>/` (WebP/GIF, icons, heroes).
- Local KaTeX for formulas on `/stats`; local fonts (Golos Text, Unbounded,
  JetBrains Mono, Roboto); inline icons from `generator/icons.json`.
- External runtime requests allowed: YouTube embeds + ordinary external links
  in page content. Everything else is local.

## 6. Metadata and domain

- `generator/site.json` holds the domain (`ufo.daredevil895.top`). The builder
  writes it into `canonical`, `og:url`, `og:image`, `sitemap.xml`, `robots.txt`.
- `meta robots=nofollow` is preserved on all pages; change deliberately if SEO
  indexing is wanted (in `generator/template.html` and meta generation).
- Domain changes: `deploy/set-domain.sh <domain>` updates `generator/site.json`,
  all `site-next/` references and `deploy/Caddyfile.site-next`. Never edit just
  one generated page.

## 7. Deployment

- Copy `site-next/` to the web root, e.g. `/srv/ufo-site/site-next`.
- Install `deploy/Caddyfile.site-next` as a Caddy site block (TLS cert paths,
  `root`, `file_server`, `Cache-Control` for `/assets/*`, `no-cache` for HTML).
- Reload Caddy (`systemctl reload caddy`). No backend process is required; the
  server only serves static files.

## 8. Constraints

- Keep the site static: no server-side runtime, database or external CDN.
- Do not restore legacy Tilda markup, `/assets/vendor/...` paths or trackers.
- Keep URLs root-relative and clean (`/slug`); outputs are directories with
  `index.html`.
- `site-next/` is generated output but committed so the site can be deployed
  directly from the repository.
