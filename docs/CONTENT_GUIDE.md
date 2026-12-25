# Content and Media Guide

How to edit pages of the active static frontend in `site-next/`.

## 1. Sources of truth

- Page metadata/hero/nav/footer: `generator/pages/<slug>.json`
- Page body content: `generator/pages/<slug>.body.html`
- Shared shell/head/nav/footer: `generator/template.html`,
  `generator/site.json`, `generator/icons.json`
- Page layouts: `generator/layouts/guide.html`, `hub.html`, `home.html`
- Assets: `site-next/assets/` (CSS, JS, fonts, icons, KaTeX, media)
- Never edit generated HTML in `site-next/` for content changes — edit the
  generator sources and rebuild. Exception: shared/page CSS/JS under
  `site-next/assets/` can be edited directly.

After any edit:

```bash
python3 generator/build.py <slug>      # or without slug for all pages
python3 tools/check_site_next.py
python3 -m http.server 8096 --bind 127.0.0.1 --directory site-next
# open http://127.0.0.1:8096/<slug>/
```

## 2. Routes and links

- Routes are clean directories: `site-next/<slug>/index.html` -> `/slug`;
  home is `site-next/index.html` -> `/`.
- Use root-relative paths (`/about`, `/assets/...`), never relative `../`
  paths or `<slug>.html`.
- Internal links to sections use ids defined on `<section id="...">`; the
  builder derives the table of contents from those ids and `<h2>` headings.
- External links open in a new tab with `target="_blank" rel="noopener noreferrer"`.

## 3. Editing text or links

1. Open `generator/pages/<slug>.body.html` and change the text/markup.
2. Update `generator/pages/<slug>.json` if the change affects `title`,
   `description`, hero heading/lead, quick links or footer links.
3. Rebuild the page and run the checker.

## 4. Images and media

- Page media lives in `site-next/assets/media/<slug>/` (WebP preferred, GIFs
  for animations). Reference it as `${asset_base}media/<slug>/<file>` in body
  HTML or in `generator/pages/<slug>.json`.
- Shared site images: `site-next/assets/media/home/`, `assets/img/` (logo,
  og-default image), `assets/icons/favicon.ico`.
- Give every image explicit `width`/`height` and meaningful `alt`; use
  `loading="lazy"` for below-the-fold images.
- Photo galleries/large content images are enhanced by the shared lightbox in
  `site-next/assets/js/page.js` (no markup changes needed for ordinary images).

## 5. Styles and scripts

- Shared styles: `site-next/assets/css/base.css`, `theme-journal.css`,
  `theme-journal-dark.css`, `fonts.css`.
- Page-specific CSS: `site-next/assets/css/pages/<slug>.css`; enable it via
  `"styles": [...]` in `generator/pages/<slug>.json` if not linked already.
- Page scripts: `site-next/assets/js/page.js` (theme switch, progress bar, TOC,
  lightbox, mobile nav), `math.js` (KaTeX on `/stats`),
  `home-scene.bundle.js` (home Three.js hero).
- Support both light and dark reading themes; test desktop (~1440px), tablet
  (~1024px) and mobile (~390px) widths.

## 6. Adding or changing a page

- Copy an existing `generator/pages/<slug>.{json,body.html}` pair, set `slug`,
  `output` (`site-next/<slug>/index.html`), `layout` and metadata.
- Add navigation/footer links in `generator/site.json` if needed.
- Rebuild all pages (`python3 generator/build.py`) so `sitemap.xml` updates,
  then run `python3 tools/check_site_next.py`.
