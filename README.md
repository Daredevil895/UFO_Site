# UFO_Site

UFO Database — a static Russian-language reference site for *Final Fantasy XIV*
(29 pages). The frontend in `site-next/` is generated from
`generator/pages/*.json` by a small Python static-site generator and served as
plain static files by Caddy (`deploy/Caddyfile.site-next` with `file_server`).
There is no backend, database, Tilda runtime or external CDN.

## Documentation

- [`generator/README.md`](generator/README.md) - generator layout, page JSON/body format, home 3D scene bundle.
- [`site-next/README.md`](site-next/README.md) - frontend overview and local preview.
- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) - generator/build flow, repository layout, routing, domain and deployment.
- [`docs/CONTENT_GUIDE.md`](docs/CONTENT_GUIDE.md) - editing text, links, media and styles.
- [`docs/PAGES.md`](docs/PAGES.md) - all 29 routes and their generator sources.
- [`docs/ROADMAP.md`](docs/ROADMAP.md) - planned future work.
- [`tools/import-report.txt`](tools/import-report.txt) - one-time historical Tilda import report.

## Quick start

Preview the static frontend with any file server:

```bash
python3 -m http.server 8096 --bind 127.0.0.1 --directory site-next
# open http://127.0.0.1:8096/
```

Rebuild pages from the generator sources (Python 3, standard library only):

```bash
python3 generator/build.py                  # all pages
python3 generator/build.py craftgathering   # one page
python3 tools/check_site_next.py            # metadata/asset/markup checks
```

`generator/build.py` renders `generator/pages/*.json` + `*.body.html` into
`site-next/`. See `generator/README.md` for the home Three.js bundle rebuild
instructions.

## Repository layout

```text
.
├── generator/               Python static-site generator (shell, layouts, pages, home-scene sources)
├── site-next/               Generated static frontend (29 pages + assets, robots.txt, sitemap.xml)
├── prototypes/              Frozen design prototypes (not connected to site-next/)
├── deploy/
│   ├── Caddyfile.site-next  Caddy block serving site-next/ directly (file_server)
│   └── set-domain.sh        Domain rewriter for site-next/, generator/site.json, Caddyfile.site-next
├── docs/                    Project documentation (English)
├── tools/                   check_site_next.py + historical import report
├── README.md
└── LICENSE                  MIT
```

> **Note:** the legacy Tilda mirror (`site/`) and internal QA reports
> (`findings-*.md`) are not included in this repository.

## How it runs in production

- **Static site:** Caddy serves `site-next/` with `root * <deploy-dir>/site-next`
  and `file_server` (`deploy/Caddyfile.site-next`), with cache headers for `/assets/*`.
  Updating content = regenerate `site-next/` and copy it to the web root.
- **Domain:** `https://ufo.daredevil895.top` from `generator/site.json`
  (canonical, og:url, og:image, sitemap.xml, robots.txt). Change it with
  `deploy/set-domain.sh <domain>` instead of hand-editing pages.

## License

The project's own source code (generator, styles, scripts, documentation and
deployment configuration) is licensed under the [MIT License](LICENSE).

## Third-party content

The MIT License covers only the project's own code and documentation. It does
**not** cover the site content, illustrations, screenshots, icons, fonts,
game-related imagery, trademarks or other third-party materials included in
`site-next/`, `prototypes/` or `generator/`:

- *Final Fantasy XIV* and related names, logos, artwork and game content are
  trademarks and copyrights of Square Enix Holdings Co., Ltd. and its
  affiliates.
- Guide texts, external images, embedded videos and other community content
  belong to their respective authors and are used for informational
  purposes only; their rights remain with their owners.

If you reuse or redistribute the content or assets, keep these third-party
rights in mind and obtain permission where required.
