# Generator

Minimal static-site builder (Python 3, standard library only). It keeps the
shared page shell once and renders per-page content into static HTML.

```bash
python3 generator/build.py              # build all pages in generator/pages/*.json
python3 generator/build.py story        # build one page
```

Layout:

- `template.html` - HTML shell: head, theme init, header, dropdown navigation,
  `<main>` slot, footer, scripts.
- `site.json` - brand, `domain` (currently `ufo.daredevil895.top`; used for
  canonical/`og:url`/`og:image` and `robots.txt`/`sitemap.xml` URLs, matching
  `deploy/Caddyfile.site-next`), full navigation (from the old site; every
  dropdown child has an `icon` key naming an SVG in `icons.json`), footer copy.
- `icons.json` + `ICONS_LICENSE.txt` - inline line icons (Lucide, ISC/MIT
  license, see `ICONS_LICENSE.txt`) used in desktop dropdowns and mobile submenus.
- `layouts/guide.html` - article layout: hero, quick links, sticky TOC,
  sections (used by future guide pages such as `/eureka`).
- `layouts/hub.html` - link-directory layout used by `/story`, `/housing`,
  `/hudguides`: hero + authored hub sections.
- `layouts/home.html` - full-screen homepage 3D scene: real Three.js WebGL stage
  (starfield, 3D saucer, volumetric beam, glowing mandrake, dust, staged intro,
  pointer/scroll parallax) on desktop `>= 1000px`, with static rendered stills
  (`assets/media/home/scene-desktop.webp`, `scene-desktop-wide.webp`,
  `scene-mobile.webp`) as the fallback for stacked `< 1000px` layouts, reduced
  motion, no-JS and WebGL failure. Sources live in `home-scene/` (`scene.js` DOM
  controller, `stage.js` scene + timeline, `beam.js`, `saucer.js`, `mandrake.js`);
  the prebuilt bundle is `site-next/assets/js/home-scene.bundle.js` (see the
  bundle note below and `assets/css/pages/home.css` for the hero CSS).
- `pages/<name>.json` - page metadata, output path, `asset_base`, optional hero
  (image/tag/caption/aspect), footer links, body fragment filename.
- `pages/<name>.body.html` - authored content blocks. Use `${asset_base}` in
  asset paths.

The builder derives tables of contents from `<section id="...">` + `<h2>`,
checks quick-link and footer anchors, rejects duplicate ids and unresolved
placeholders, and only writes inside the project root.

Home 3D bundle (`home-scene/` is not needed by `build.py`; rebuild the bundle only
when those sources change). Three.js 0.187 and esbuild are not project dependencies;
run them from a local install via `NODE_PATH`:

```bash
NODE_PATH=<npm-root>/node_modules <npm-root>/node_modules/.bin/esbuild \
  generator/home-scene/scene.js --bundle --minify --format=iife \
  --outfile=site-next/assets/js/home-scene.bundle.js
```

Current output: all 29 pages in `site-next/` (home + 28 content pages), plus
`site-next/robots.txt` and `site-next/sitemap.xml`, using
`https://ufo.daredevil895.top` from `site.json` (run
`deploy/set-domain.sh <domain>` to change it across `site.json`, `site-next/`,
and `deploy/Caddyfile.site-next`). The original mirrored site stays untouched in
`site/` (legacy placeholder `https://ufo.example.com`). Run
`python3 tools/check_site_next.py` for metadata, asset and forbidden-Tilda
checks. Page CSS lives in `site-next/assets/css/pages/`; `/stats` uses local
KaTeX (`assets/katex/` + `assets/js/math.js`).
