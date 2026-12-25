#!/usr/bin/env python3
"""Consistency checks for the staged new frontend in site-next/ (stdlib only)."""

from __future__ import annotations

import json
import re
import sys
from pathlib import Path
from urllib.parse import unquote

ROOT = Path(__file__).resolve().parent.parent
SITE = ROOT / "site-next"
DOMAIN = json.loads((ROOT / "generator" / "site.json").read_text(encoding="utf-8"))["domain"]
BASE_URL = f"https://{DOMAIN}"

PAGES = [
    "", "about", "battlecontent", "bozja", "casino",
    "collectables", "craftgathering", "eureka", "extremes", "extremes2",
    "fashion", "fates", "grandcompany", "guidespve", "housing",
    "hudguides", "hunt", "macro", "minions", "newbie",
    "occult", "pro-relics", "relics", "sidequests", "sightseeing",
    "stats", "story", "submarines", "treasurehunt", "battlecontent/worqor-lar-dor",
    "battlecontent/everkeep", "battlecontent/sphenes-burden", "battlecontent/recollection", "battlecontent/necrons-embrace", "battlecontent/windward-wilds",
    "battlecontent/hell-on-rails", "battlecontent/the-unmaking", "battlecontent/m1s", "battlecontent/m2s", "battlecontent/m3s",
    "battlecontent/m4s", "battlecontent/m5s", "battlecontent/m6s", "battlecontent/m7s", "battlecontent/m8s",
    "battlecontent/m9s", "battlecontent/m10s", "battlecontent/m11s", "battlecontent/m12s",
]

FORBIDDEN = [
    "/assets/vendor", "tildacdn", "tilda.cc", "tilda.ws", "tildafavicon", "tilda publishing",
    "tn-atom", "t396", "t-slds", "tildalabel", "tildacopy", "tilda-stat", "tilda-events",
    "data-tilda-event-name", "made on tilda",
]
ATTR_RE = re.compile(r'(?:href|src)="([^"]+)"')
CSS_URL_RE = re.compile(r"url\('([^']+)'\)")


def page_path(slug: str) -> Path:
    return SITE / "index.html" if not slug else SITE / slug / "index.html"


def expected_path(slug: str) -> str:
    return "/" if not slug else f"/{slug}"


def known_routes() -> set[str]:
    routes = {expected_path(slug) for slug in PAGES}
    routes.update({"/robots.txt", "/sitemap.xml"})
    return routes


def check_asset(ref: str, source: Path, missing: list[str]) -> None:
    clean = unquote(ref.split("#", 1)[0].split("?", 1)[0])
    if not clean:
        return
    if clean.startswith("/assets/"):
        target = (SITE / clean.lstrip("/")).resolve()
    else:
        target = (source.parent / clean).resolve()
    if SITE.resolve() not in target.parents and target != SITE.resolve():
        missing.append(f"{source.relative_to(SITE)} -> escapes site-next: {ref}")
    elif not target.is_file():
        missing.append(f"{source.relative_to(SITE)} -> {ref}")


def main() -> int:
    problems: list[str] = []
    warnings: list[str] = []
    routes = known_routes()
    html_files = sorted(SITE.glob("**/*.html"))
    meta_checked = 0

    for slug in PAGES:
        path = page_path(slug)
        if not path.is_file():
            problems.append(f"missing page: {expected_path(slug)} ({path.relative_to(ROOT)})")
            continue
        meta_checked += 1
        raw = path.read_text(encoding="utf-8")
        low = raw.lower()
        for marker in FORBIDDEN:
            if marker in low:
                problems.append(f"{path.relative_to(SITE)}: forbidden marker {marker!r}")
        if "${" in raw:
            problems.append(f"{path.relative_to(SITE)}: unresolved placeholder")
        need = expected_path(slug)
        if 'name="robots" content="nofollow"' not in raw:
            problems.append(f"{path.relative_to(SITE)}: missing meta robots=nofollow")
        if f'rel="canonical" href="{BASE_URL}{need if need != "/" else "/"}' not in raw:
            problems.append(f"{path.relative_to(SITE)}: bad canonical (expected {need})")
        if f'property="og:url" content="{BASE_URL}{need if need != "/" else "/"}' not in raw:
            problems.append(f"{path.relative_to(SITE)}: bad og:url (expected {need})")
        if not re.search(r"<title>[^<]+</title>", raw):
            problems.append(f"{path.relative_to(SITE)}: missing title")
        if not re.search(r'name="description" content="[^"]+"', raw):
            problems.append(f"{path.relative_to(SITE)}: missing description")
        if "<h1" not in raw:
            problems.append(f"{path.relative_to(SITE)}: missing h1")

    missing_assets: list[str] = []
    for html in html_files:
        raw = html.read_text(encoding="utf-8")
        for ref in ATTR_RE.findall(raw):
            if ref.startswith(("http://", "https://", "mailto:", "tel:", "data:", "javascript:")):
                continue
            if ref.startswith("#"):
                continue
            clean = ref.split("#", 1)[0].split("?", 1)[0]
            if clean.startswith("/assets/"):
                check_asset(ref, html, missing_assets)
            elif clean.startswith("/"):
                route = "/" + clean.strip("/")
                if route not in routes:
                    warnings.append(f"{html.relative_to(SITE)} -> unknown internal route {ref}")
            elif clean.endswith((".css", ".js", ".png", ".jpg", ".jpeg", ".webp", ".gif", ".svg", ".woff2", ".ico")):
                check_asset(ref, html, missing_assets)
    for css in SITE.glob("**/*.css"):
        for ref in CSS_URL_RE.findall(css.read_text(encoding="utf-8")):
            if ref.startswith(("http://", "https://", "data:")):
                continue
            check_asset(ref, css, missing_assets)

    problems.extend(f"missing asset: {item}" for item in missing_assets)
    print(f"pages checked: {meta_checked}/{len(PAGES)}; html files: {len(html_files)}; assets: {len(list((SITE / 'assets').rglob('*')))}")
    print(f"problems: {len(problems)}; warnings: {len(warnings)}")
    for item in problems[:80]:
        print("  PROBLEM", item)
    if len(problems) > 80:
        print(f"  ... and {len(problems) - 80} more")
    for item in warnings[:30]:
        print("  warn", item)
    if len(warnings) > 30:
        print(f"  ... and {len(warnings) - 30} more warnings")
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main())
