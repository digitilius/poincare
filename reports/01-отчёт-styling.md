# Технический отчёт: @digitilius/poincare v0.2.0 — Styling & Rendering

Дата замеров: 2026-12-21. Окно браузера: **1280×960**, Chromium (Playwright headless).  
Скрипты: `scripts/bench-styling.mjs` → `reports/poincare-styling-bench.json`; baseline v0.1 — `reports/poincare-v0.1.json`.

## 1. Архитектурное разделение

| Слой | Ответственность в v0.2 |
|------|----------------------|
| **Data model** | `PoincareGraphInput`, `validateGraph`, индекс и политики mount/hub остаются вне стиля |
| **Layout & geometry** | Гиперболическая укладка и geodesic-trim рёбер — в адаптере hypertree (`path-trim`, spanning tree) |
| **Navigation** | `focus` / `c-goto` / `c-rebuild`, история — без смены стилевого контракта |
| **Style resolution** | `StyleManager`, темы, merge, precedence, `semanticZoom`, `NodeStyleFn` / `EdgeStyleFn` |
| **Rendering** | `node-shape-layer`, SVG markers, кастомные `NodeRenderer` / `EdgeRenderer`, caption/label слой |

Доменные эвристики (Spring FQCN, таксономия, цвета клад) **только в `demos/`**; проверки `check-no-spring-in-src` и boundary-тест demos остаются зелёными.

## 2. Аудит d3-hypertree (этап 1) — ключевые находки

- **SVG ID scoping** — префиксы `instanceId` для слоёв, маркеров и подписей; несколько `PoincareViewer` на одной странице не конфликтуют.
- **`node-shape-layer`** — фигуры узлов отделены от hypertree circles, якоря совпадают при drag.
- **Geodesic boundary trimming** — рёбра обрезаются по диску и радиусу узла; стрелки снаружи узла при увеличенном `radius`.
- **`caption-hover` / focus pill** — в тёмной теме фон подписи фокуса не белый (регрессионный тест).
- **`prefers-reduced-motion`** — класс `poincare-reduced-motion`, длительность анимаций → 0.

## 3. Публичный styling API (v0.2)

**Четыре уровня:** тема (`setTheme`), статический стиль (`setStyle` / `updateStyle` / `resetStyle`), динамические функции (`setNodeStyle`, `setEdgeStyle`, `setLabelFormatter`), LOD / semantic zoom (`style.semanticZoom`) и рендереры (`registerNodeRenderer`, …).

**Precedence (7 уровней):** тема → базовый config → type rules → semantic-zoom level → state → style fn → санитизация.

**Импорт/экспорт:** `exportStyle` / `importStyle` с валидацией и отклонением небезопасных значений (`url()`, невалидные темы).

**Multi-instance:** каждый viewer несёт свой `data-poincare-instance`, изолированные стили и destroy не затрагивает соседей (демо `multi-instance`).

## 4. Пять режимов benchmark (Spring graph, H4 hide)

Источник: **`reports/poincare-styling-bench.json`**. Сравнение с v0.1 без стиля — **`reports/poincare-v0.1.json`** (режим A близок к тому же сценарию mount/goto).

| Режим | Описание | initialMountMs | AAC→ARAC | AAC→ARAC→DLBF | theme switch (light+minimal) | rebuildCount | styleResolveMs | frame p50 / p95 (ms) |
|-------|----------|---------------:|---------:|--------------:|-----------------------------:|-------------:|-----------------:|---------------------:|
| **A** | classic, без style fn, LOD off | **188.6** | **1425.3** | **2186.4** | **1.1** | **0** | **199.6** | **16.70 / 16.70** |
| **B** | static `dark` после mount | **158.8** | **1140.4** | **1708.3** | **0.8** | **0** | **169.0** | **16.60 / 16.80** |
| **C** | degree + edge role fn | **230.1** | **1742.3** | **2191.5** | **0.7** | **0** | **189.7** | **16.70 / 16.80** |
| **D** | semantic zoom + hysteresis | **237.3** | **1494.6** | **1765.8** | **0.9** | **0** | **169.6** | **16.70 / 16.80** |
| **E** | custom SVG renderer (все узлы) | **174.7** | **2264.1** | **2280.4** | **0.9** | **0** | **370.7** | **16.60 / 16.80** |

**v0.1 baseline (тот же граф, без styling API):** `initialMountMs` **208.6**; AAC→ARAC **786.9** ms; AAC→…→DLBF **1399.5** ms; `rebuildCount` **0** (`reports/poincare-v0.1.json`).

Монтирование **1555** вершин во всех режимах; видимые path рёбер на DLBF **101** (как v0.1). Переключение темы — субмиллисекундное обновление CSS vars без remount.

## 5. Демонстрации v0.2

| Демо | Назначение |
|------|------------|
| `demos/style-playground` | Интерактивные тема/диск/узлы/рёбра/labels/LOD/анимация, телеметрия `rebuildCount` / `styleEpoch`, JSON import/export |
| `demos/themes-four` | 4 темы × 5 фигур узлов; target visual regression |
| `demos/code-explorer` | Spring ~1.5k классов, demo-side цвета пакетов, рёбра по роли фокуса, semantic zoom, hubs toggle |
| `demos/tree-of-life` | Собственный JSON таксономии, clade colors, PNG data-URL, кастомный `taxon` renderer |
| `demos/multi-instance` | Два viewer (dark/light), destroy/re-init изоляция |

Все демо импортируют только `@digitilius/poincare` и `style.css`.

## 6. Тесты

- `tests/browser/demos-and-visual.spec.ts` — 20 скриншотов `themes-four` (`maxDiffPixelRatio: 0.03`) + smoke playground / explorer / tree / multi-instance.
- Существующие `styling.spec.ts`, `pr2-features.spec.ts`, spring/hierarchy — без регрессии.
- `npm run ci` — typecheck, build, unit, browser, pack:smoke.

## 7. Безопасность

Санитизация цветов и `image` URL, запрет `url()` в заливках, безопасный `importStyle`, `sanitizeImageUrl` в публичном API.

## 8. Отложено

- WebGL / Canvas / HTML рендереры (только SVG + слой фигур / custom SVG host).
- Недефолтная геометрия рёбер (только geodesic).
- Self-loop визуализация.
- Официальные React/Vue обёртки.

## 9. Воспроизведение

```bash
npm ci && npm run build
npm run bench-styling    # writes reports/poincare-styling-bench.json
npm run test:browser     # demos + visual regression
npx vite demos/style-playground
```