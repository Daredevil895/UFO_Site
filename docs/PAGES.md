# Page Inventory

All 29 generated routes in `site-next/`. Each page is built from
`generator/pages/<name>.json` + `<name>.body.html` into
`site-next/<slug>/index.html` (home: `site-next/index.html`).

| Route | Title | Heading | Generator source |
| --- | --- | --- | --- |
| `/` | UFO Database — партия UFO из Final Fantasy XIV | Лучшая свалка нормальной и паранормальной инфы по FFXIV | `home` |
| `/about` | О нас — UFO Database | О нас | `about` |
| `/battlecontent` | PVE гайды — UFO Database | Боевые энкаунтеры | `battlecontent` |
| `/bozja` | Бозжа — UFO Database | Бозжа | `bozja` |
| `/casino` | Казино — UFO Database | Казино | `casino` |
| `/collectables` | Collectables — UFO Database | Collectables | `collectables` |
| `/craftgathering` | Крафт и сбор — UFO Database | Крафт и сбор | `craftgathering` |
| `/eureka` | Эврика! — UFO Database | Эврика! | `eureka` |
| `/extremes` | Экстримы 2.0-4.0 — UFO Database | Экстримы 2.0-4.0 | `extremes` |
| `/extremes2` | Экстримы 5.0-6.0 — UFO Database | Экстримы 5.0-6.0 | `extremes2` |
| `/fashion` | Дом моды — UFO Database | Дом моды | `fashion` |
| `/fates` | Редкие фейты — UFO Database | Редкие фейты | `fates` |
| `/grandcompany` | Гранд Компани — UFO Database | Гранд Компани | `grandcompany` |
| `/guidespve` | ПВЕ: выпрямление рук — UFO Database | Как сбросить клешни и начать дамажить | `guidespve` |
| `/housing` | Хаусинг — UFO Database | Хаусинг | `housing` |
| `/hudguides` | Настройки игры — UFO Database | Как играть с комфортом | `hudguides` |
| `/hunt` | Хант трейны — UFO Database | Хант трейны | `hunt` |
| `/macro` | Макросы — UFO Database | Макросы | `macro` |
| `/minions` | Миньоны — UFO Database | Мой маленький миньон | `minions` |
| `/newbie` | Советы новичкам — UFO Database | Новичкам | `newbie` |
| `/occult` | Оккульт Кресент — UFO Database | Оккульт Кресент | `occult` |
| `/pro-relics` | Ультимативный гайд по реликам — UFO Database | Ультимативный гайд по реликам | `pro-relics` |
| `/relics` | Релики — UFO Database | Релики | `relics` |
| `/sidequests` | Сайдквесты — UFO Database | Крутые сайдквесты | `sidequests` |
| `/sightseeing` | Sightseeing Log — UFO Database | Sightseeing Log | `sightseeing` |
| `/stats` | Показатели игрока — UFO Database | Показатели игрока | `stats` |
| `/story` | Сюжет — UFO Database | Story & MSQ | `story` |
| `/submarines` | Подлодки — UFO Database | Подлодки и дирижабли | `submarines` |
| `/treasurehunt` | Карты сокровищ — UFO Database | Карты сокровищ | `treasurehunt` |

## Cross-page structures

- Shared shell: sticky header with grouped dropdown navigation, mobile menu,
  theme switch (light/dark reading theme), reading progress bar, footer with
  author/social links. Rendered by `generator/template.html`.
- Page layouts: `guide` (hero + quick links + TOC + article sections),
  `hub` (hero + link directory) and `home` (full-screen Three.js scene).
- Shared interactive features in `site-next/assets/js/page.js`: theme switch,
  mobile nav, section TOC highlighting, reading progress, image lightbox.
- `/stats` formulas use local KaTeX; `/home` hero uses prebuilt
  `assets/js/home-scene.bundle.js` with static WebP fallbacks.
- YouTube embeds appear on `/bozja` (1), `/eureka` (3), `/hunt` (1),
  `/occult` (6).
