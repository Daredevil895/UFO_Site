#!/usr/bin/env python3
"""Tiny static-site builder: shared shell + layout + page content -> HTML files.

Usage: python3 generator/build.py [page ...]   (no args = all pages/*.json)
Standard library only; outputs are static HTML (no runtime dependency).
"""

from __future__ import annotations

import hashlib
import html
import json
import re
import sys
from pathlib import Path
from string import Template

ROOT = Path(__file__).resolve().parent.parent
GEN = Path(__file__).resolve().parent
SHELL = Template((GEN / "template.html").read_text(encoding="utf-8"))
SITE = json.loads((GEN / "site.json").read_text(encoding="utf-8"))
SITE_URL = f"https://{SITE['domain']}"
ICONS = json.loads((GEN / "icons.json").read_text(encoding="utf-8"))


def esc(value) -> str:
    return html.escape(str(value), quote=True)


def strip_tags(fragment: str) -> str:
    return html.unescape(re.sub(r"<[^>]+>", "", fragment)).strip()


def is_external(href: str) -> bool:
    return href.startswith(("http://", "https://"))


def toc_from_body(body: str) -> list[tuple[str, str]]:
    # shortcut: assumes no nested <section> in body; move to an HTML parser if that changes.
    entries: list[tuple[str, str]] = []
    for match in re.finditer(r'<section\b[^>]*\bid="([^"]+)"[^>]*>(.*?)</section>', body, re.S):
        section_id, section_html = match.group(1), match.group(2)
        heading = re.search(r"<h2\b[^>]*>(.*?)</h2>", section_html, re.S)
        if not heading:
            raise ValueError(f"section #{section_id} has no <h2>")
        entries.append((section_id, strip_tags(heading.group(1))))
    if not entries:
        raise ValueError("page body has no <section id=...> blocks")
    ids = [entry[0] for entry in entries]
    if len(ids) != len(set(ids)):
        raise ValueError(f"duplicate section ids: {ids}")
    return entries


def render_nav(current_slug: str) -> tuple[str, str]:
    desktop: list[str] = []
    mobile: list[str] = []
    for index, item in enumerate(SITE["nav"], start=1):
        children = item.get("children") or []
        label = esc(item["label"])
        href = item.get("href") or ""
        if children:
            current_here = any(child["href"] == f"/{current_slug}" for child in children)
            wide = " nav-dropdown--wide" if len(children) > 5 else ""
            desktop.append(
                f'        <div class="nav-item{" is-current" if current_here else ""}" data-nav-item>\n'
                f'          <button class="nav-trigger" type="button" aria-expanded="false" aria-controls="nav-menu-{index}">{label}'
                '<svg class="nav-chevron" viewBox="0 0 12 12" aria-hidden="true"><path d="M2.5 4.5 6 8l3.5-3.5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg></button>\n'
                f'          <div class="nav-dropdown{wide}" id="nav-menu-{index}">\n'
                '            <div class="nav-dropdown-inner">'
            )
            mobile.append(f'      <details class="mobile-group">\n        <summary>{label}</summary>\n        <div class="mobile-subnav">')
            for child in children:
                child_href = child["href"]
                attrs = [f'href="{esc(child_href)}"']
                if is_external(child_href):
                    attrs.append('class="is-external" target="_blank" rel="noopener noreferrer"')
                if child_href == f"/{current_slug}":
                    attrs.append('aria-current="page"')
                icon_name = child.get("icon")
                if not icon_name or icon_name not in ICONS:
                    raise ValueError(f"nav item {child['label']!r} needs a valid icon in icons.json")
                inner = (
                    '<span class="nav-icon" aria-hidden="true">'
                    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">'
                    f'{ICONS[icon_name]}</svg></span>'
                    f'<span class="nav-label">{esc(child["label"])}</span>'
                )
                a = f'<a {" ".join(attrs)}>{inner}</a>'
                desktop.append(f"              {a}")
                mobile.append(f"          {a}")
            desktop.append("            </div>\n          </div>\n        </div>")
            mobile.append("        </div>\n      </details>")
        else:
            attrs = [f'href="{esc(href)}"']
            if is_external(href):
                attrs.append('class="is-external" target="_blank" rel="noopener noreferrer"')
            if href == f"/{current_slug}":
                attrs.append('aria-current="page"')
            a = f'<a {" ".join(attrs)}>{label}</a>'
            desktop.append(f"        {a}")
            mobile.append(f"      {a}")
    return "\n".join(desktop), "\n".join(mobile)


def render_hero(meta: dict, layout: str, toc: list[tuple[str, str]]) -> str:
    hero = meta.get("hero") or {}
    classes = ["hero"]
    if layout == "hub":
        classes.append("hero--hub")
    art_html = ""
    if hero.get("image"):
        tag = ""
        if hero.get("tag"):
            tag = f'\n          <span class="hero-art-tag" aria-hidden="true">{esc(hero["tag"])}</span>'
        style = f' style="aspect-ratio: {esc(hero["aspect"])}"' if hero.get("aspect") else ""
        caption = ""
        if hero.get("caption") or hero.get("figure"):
            caption = (
                "\n          <figcaption>\n"
                f'            <span>{esc(hero.get("caption", ""))}</span>\n'
                + (f'            <span>{esc(hero["figure"])}</span>\n' if hero.get("figure") else "")
                + "          </figcaption>"
            )
        art_html = (
            '        <figure class="hero-art" data-parallax="0.045">\n'
            '          <div class="hero-art-frame">'
            f"{tag}\n"
            f'            <img src="{esc(meta["asset_base"])}{esc(hero["image"])}" alt="{esc(hero["alt"])}" '
            f'width="{esc(hero["width"])}" height="{esc(hero["height"])}" fetchpriority="high"{style}>\n'
            "          </div>"
            f"{caption}\n"
            "        </figure>"
        )
    else:
        classes.append("hero--single")

    meta_html = ""
    if meta.get("meta"):
        items = "\n".join(f"            <li>{esc(item)}</li>" for item in meta["meta"])
        meta_html = f'\n          <ul class="hero-meta" aria-label="Кратко о странице">\n{items}\n          </ul>'

    actions = meta.get("hero_actions")
    if actions is None and layout == "guide":
        actions = [
            {"label": "Читать гайд", "href": f"#{toc[0][0]}", "kind": "primary"},
            {"label": "Быстрые ссылки", "href": "#quick", "kind": "ghost"},
        ]
    actions_html = ""
    if actions:
        rendered_actions = []
        for action in actions:
            kind = "primary" if action.get("kind") == "primary" else "ghost"
            extra = ' target="_blank" rel="noopener noreferrer"' if is_external(action["href"]) else ""
            rendered_actions.append(
                f'            <a class="btn btn-{kind}" href="{esc(action["href"])}"{extra}>{esc(action["label"])}</a>'
            )
        links = "\n".join(rendered_actions)
        actions_html = f'\n          <div class="hero-actions">\n{links}\n          </div>'

    eyebrow = meta.get("eyebrow", "")
    eyebrow_html = f'          <p class="eyebrow">{esc(eyebrow)}</p>\n' if eyebrow else ""
    heading_html = esc(meta["heading"])
    if max((len(word) for word in meta["heading"].split()), default=0) > 9:
        heading_html = f'<span class="h1-fit">{heading_html}</span>'

    art_block = f"\n\n{art_html}" if art_html else ""
    return (
        f'    <section class="{" ".join(classes)}" id="top">\n'
        '      <div class="hero-bg" aria-hidden="true">\n'
        '        <div class="stars stars--far" data-parallax="0.05"></div>\n'
        '        <div class="stars stars--near" data-parallax="0.1"></div>\n'
        '        <div class="hero-glow" data-parallax="0.14"></div>\n'
        '        <div class="orbit orbit--one" data-parallax="0.07"></div>\n'
        '        <div class="orbit orbit--two" data-parallax="0.12"></div>\n'
        '      </div>\n\n'
        '      <div class="wrap hero-inner">\n'
        '        <div class="hero-copy">\n'
        f'{eyebrow_html}'
        f'          <h1>{heading_html}</h1>\n'
        f'          <p class="hero-lead">{esc(meta["lead"])}</p>{meta_html}{actions_html}\n'
        f'        </div>{art_block}\n'
        '      </div>\n'
        '    </section>'
    )


def render_toc_list(entries: list[tuple[str, str]], indent: str) -> str:
    lines = [f"{indent}<ol>"]
    for section_id, title in entries:
        lines.append(f'{indent}  <li><a href="#{esc(section_id)}">{esc(title)}</a></li>')
    lines.append(f"{indent}</ol>")
    return "\n".join(lines)


def render_quick(items: list[dict], section_ids: set[str]) -> str:
    cards = []
    for number, item in enumerate(items, start=1):
        href = item["href"]
        if href.startswith("#") and href[1:] not in section_ids:
            raise ValueError(f"quick link {href!r} points to a missing section")
        cards.append(
            f'''          <a class="quick-card" href="{esc(href)}">
            <span class="quick-num">{number:02d}</span>
            <strong>{esc(item["title"])}</strong>
            <span class="quick-desc">{esc(item["desc"])}</span>
            <span class="quick-arrow" aria-hidden="true">→</span>
          </a>'''
        )
    return "\n".join(cards)


def style_version(style: str) -> str:
    asset = ROOT / "site-next" / "assets" / style
    if not asset.is_file():
        return ""
    return "?v=" + hashlib.sha1(asset.read_bytes()).hexdigest()[:8]


DISCORD_SVG = (
    '<svg class="btn-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">'
    '<path fill="currentColor" d="M20.317 4.37a19.79 19.79 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.865-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.058a.082.082 0 0 0 .031.056 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028c.462-.63.874-1.295 1.226-1.994a.076.076 0 0 0-.041-.106 13.107 13.107 0 0 1-1.872-.892.077.077 0 0 1-.008-.128c.126-.094.252-.192.372-.291a.074.074 0 0 1 .078-.01c3.928 1.793 8.18 1.793 12.062 0a.074.074 0 0 1 .078.01c.12.099.247.198.373.292a.077.077 0 0 1-.006.128 12.3 12.3 0 0 1-1.873.891.077.077 0 0 0-.041.107c.36.698.772 1.363 1.225 1.993a.076.076 0 0 0 .084.028 19.84 19.84 0 0 0 6.002-3.03.077.077 0 0 0 .032-.055c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.029ZM8.02 15.331c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.956-2.419 2.157-2.419 1.211 0 2.176 1.096 2.157 2.42 0 1.333-.956 2.418-2.157 2.418Zm7.975 0c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.955-2.419 2.157-2.419 1.211 0 2.176 1.096 2.157 2.42 0 1.333-.946 2.418-2.157 2.418Z"/>'
    "</svg>"
)


def render_page(page_path: Path) -> Path:
    meta = json.loads(page_path.read_text(encoding="utf-8"))
    layout = meta.get("layout", "guide")
    asset_base = meta["asset_base"]
    # Body is trusted authored HTML; only the asset prefix is substituted, so literal "$" stays safe.
    body = (GEN / meta["body"]).read_text(encoding="utf-8").replace("${asset_base}", asset_base).strip()
    toc = toc_from_body(body)
    section_ids = {section_id for section_id, _ in toc}

    layout_path = GEN / "layouts" / f"{layout}.html"
    if not layout_path.is_file():
        raise ValueError(f"unknown layout {layout!r} in {page_path.name}")
    layout_values = {
        "asset_base": asset_base,
        "hero": render_hero(meta, layout, toc),
        "hub_body": body,
    }
    if layout == "home":
        footer_title = meta.get("footer_section_title", "Разделы")
        footer_ids = meta.get("footer_links") or [section_id for section_id, _ in toc[:4]]
        title_by_id = dict(toc)
        action_lines = []
        for action in meta.get("hero_actions") or []:
            kind = "primary" if action.get("kind") == "primary" else "ghost"
            extra = ' target="_blank" rel="noopener noreferrer"' if is_external(action["href"]) else ""
            icon = action.get("icon")
            if icon == "discord":
                kind += " btn-discord"
                label = f"{DISCORD_SVG}{esc(action['label'])}"
            else:
                label = esc(action["label"])
            action_lines.append(
                f'        <a class="btn btn-{kind}" href="{esc(action["href"])}"{extra}>{label}</a>'
            )
        layout_values.update(
            {
                "heading": esc(meta["heading"]),
                "lead": esc(meta["lead"]),
                "hero_meta": "\n".join(f"        <li>{esc(item)}</li>" for item in meta.get("meta", [])),
                "hero_actions": "\n".join(action_lines),
            }
        )
    elif layout == "guide":
        quick = meta.get("quick") or {"title": "", "note": "", "items": []}
        quick_block = ""
        if quick.get("items"):
            quick_block = (
                '    <section class="quick-links" id="quick" aria-labelledby="quick-title">\n'
                '      <div class="wrap">\n'
                '        <div class="quick-head">\n'
                f'          <p class="section-kicker" id="quick-title">{esc(quick["title"])}</p>\n'
                f'          <p class="quick-note">{esc(quick["note"])}</p>\n'
                "        </div>\n"
                '        <div class="quick-grid">\n'
                f'{render_quick(quick["items"], section_ids)}\n'
                "        </div>\n"
                "      </div>\n"
                "    </section>\n"
            )
        guide_links = meta.get("footer_links") or [section_id for section_id, _ in toc[:4]]
        title_by_id = dict(toc)
        mobile_toc = (
            '        <details class="mobile-toc">\n'
            "          <summary>Содержание гайда</summary>\n"
            f'{render_toc_list(toc, "          ")}\n'
            "        </details>"
        )
        layout_values.update(
            {
                "quick_block": quick_block,
                "toc_desktop": render_toc_list(toc, "        "),
                "mobile_toc": mobile_toc,
                "article_body": body,
            }
        )
        footer_title = meta.get("footer_section_title", "Гайд")
        footer_ids = guide_links
    else:
        footer_title = meta.get("footer_section_title", "Разделы")
        footer_ids = meta.get("footer_links") or [section_id for section_id, _ in toc[:4]]
        title_by_id = dict(toc)

    footer_entries: list[tuple[str, str]] = []
    for spec in footer_ids:
        if isinstance(spec, dict):
            footer_entries.append((spec["href"], spec["label"]))
        elif spec in title_by_id:
            footer_entries.append((f"#{spec}", title_by_id[spec]))
        else:
            raise ValueError(f"footer link points to a missing section: {spec}")
    footer_guide_links = "\n".join(
        f'            <li><a href="{esc(href)}">{esc(label)}</a></li>'
        for href, label in footer_entries
    )

    layout_html = Template(layout_path.read_text(encoding="utf-8")).substitute(layout_values)
    nav_desktop, nav_mobile = render_nav(str(meta.get("slug", "")))
    footer_community_links = "\n".join(
        f'            <li><a href="{esc(link["href"])}">{esc(link["label"])}</a></li>'
        for link in SITE["footer_community"]
    )
    canonical = str(meta.get("canonical") or f"/{str(meta.get('slug', '')).strip('/')}")
    if not canonical.startswith("/"):
        canonical = "/" + canonical
    canonical_url = SITE_URL + (canonical if canonical == "/" else canonical.rstrip("/"))
    og_image = meta.get("og_image")
    og_image_tag = (
        f'  <meta property="og:image" content="{SITE_URL}{esc(asset_base)}{esc(og_image)}">'
        if og_image
        else ""
    )
    page_styles = "\n".join(
        f'  <link rel="stylesheet" href="{esc(asset_base)}{esc(style)}{style_version(style)}">'
        for style in meta.get("styles", [])
    )
    shell_values = {
        "title": esc(meta["title"]),
        "description": esc(meta["description"]),
        "canonical_url": esc(canonical_url),
        "og_image_tag": og_image_tag,
        "page_styles": page_styles,
        "extra_head": meta.get("extra_head", ""),
        "extra_scripts": meta.get("extra_scripts", ""),
        "theme_color": esc(meta.get("theme_color", "#090C14")),
        "favicon": esc(meta.get("favicon", "icons/favicon.ico")),
        "asset_base": esc(asset_base),
        "site_name": esc(SITE["name"]),
        "brand_primary": esc(SITE["brand"][0]),
        "brand_secondary": esc(SITE["brand"][1]),
        "nav_desktop": nav_desktop,
        "nav_mobile": nav_mobile,
        "main": layout_html,
        "footer_note": esc(SITE["footer_note"]),
        "footer_guide_title": esc(footer_title),
        "footer_guide_links": footer_guide_links,
        "footer_community_links": footer_community_links,
        "footer_bottom": esc(SITE["footer_bottom"]),
        "footer_back": esc(SITE["footer_back"]),
    }
    rendered = SHELL.substitute(shell_values)
    if "${" in rendered:
        raise ValueError(f"unresolved placeholder in {page_path.name}")
    output = (ROOT / meta["output"]).resolve()
    if ROOT not in output.parents:
        raise ValueError(f"output escapes project root: {meta['output']}")
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(rendered, encoding="utf-8")
    return output


def main(argv: list[str]) -> int:
    pages_dir = GEN / "pages"
    names = argv or sorted(p.stem for p in pages_dir.glob("*.json"))
    for name in names:
        page_path = pages_dir / f"{name}.json"
        if not page_path.is_file():
            print(f"unknown page: {name}", file=sys.stderr)
            return 2
        output = render_page(page_path)
        print(f"built {name}: {output.relative_to(ROOT)}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
