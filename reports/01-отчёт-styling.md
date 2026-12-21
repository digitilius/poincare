# Технический отчёт: @digitilius/poincare v0.2.0 — Styling & Rendering

Дата замеров: **2026-12-21** (`recordedAt` в JSON: **2026-12-21T12:23:03.775Z**). Окно браузера: **1280×960**, Chromium (Playwright headless).  
Скрипт: `scripts/bench-styling.mjs` (`samplesPerMode`: **3**; в таблице — **median**, округление до 0.1 ms).  
Файлы метрик: **`reports/poincare-styling-bench.json`**, baseline навигации v0.1 — **`reports/poincare-v0.1.json`**.

## 1. Архитектурное разделение

| Слой | Ответственность в v0.2 |
|------|------------------------|
| **Data model** | `PoincareGraphInput`, `validateGraph`, mount/hub политики |
| **Layout & geometry** | hypertree-укладка, geodesic trim рёбер (`path-trim`) |
| **Navigation** | `focus` / `c-goto` / `c-rebuild`, история |
| **Style resolution** | `StyleManager`, темы, merge, semantic zoom, style fn |
| **Rendering** | `node-shape-layer`, маркеры рёбер, custom `NodeRenderer` |

Доменные эвристики (Spring, таксономия) только в `demos/`; `check-no-spring-in-src` и boundary-тест demos — зелёные.

## 2. Аудит d3-hypertree (этап 1) — ключевые находки

- **SVG ID scoping** — префиксы `instanceId` на слоях и маркерах.  
- **`node-shape-layer`** — фигуры узлов отдельно от hypertree circles.  
- **Geodesic boundary trimming** — обрезка рёбер по диску и радиусу узла.  
- **`caption-hover` / focus pill** — тёмная тема без белого прямоугольника подписи.  
- **`prefers-reduced-motion`** — класс `poincare-reduced-motion`.

## 3. Публичный styling API (v0.2)

Четыре уровня: тема, статический `setStyle` / `updateStyle`, динамические `setNodeStyle` / `setEdgeStyle`, semantic zoom и `registerNodeRenderer`.  
Импорт/экспорт JSON с валидацией; multi-instance изоляция (`data-poincare-instance`).

## 4. Методология benchmark

- Каждый режим **A–E** монтируется **заново** с конфигурацией режима уже в `PoincareViewer` (`?bench=1&mode=…`).  
- **3 прогона** на режим; ниже — **медиана** (`modes.*.median`).  
- `styleResolveMs` — время двух `refreshStyles()` при переключении темы **light → minimal**.  
- `rafIntervalP50Ms` / `rafIntervalP95Ms` — интервал **requestAnimationFrame** (~60 Hz), **не** стоимость стиля.  
- `rendererErrorCount` **0** (иначе harness падает).  
- `visibleNodes` — hypertree `-nodes` circles с `getBoundingClientRect().width ≥ 0.5`, либо слой `poincare-node-shapes`, когда он активен.

## 5. Сравнение режимов (медиана, Spring H4 hide, фокус DLBF)

| Режим | initialMountMs | AAC→ARAC | ARAC→DLBF | themeSwitchMs | styleResolveMs | raf p50 / p95 (ms) | visibleNodes | visibleEdges |
|-------|---------------:|---------:|----------:|--------------:|---------------:|-------------------:|-------------:|-------------:|
| **A** | **168.7** | **1019.6** | **1662.0** | **293.0** | **292.5** | **16.6 / 16.8** | **1041** | **101** |
| **B** | **186.6** | **1035.5** | **1478.5** | **280.6** | **280.0** | **16.7 / 16.7** | **1041** | **101** |
| **C** | **164.5** | **1423.0** | **2009.9** | **411.7** | **410.9** | **16.7 / 16.8** | **1041** | **101** |
| **D** | **213.8** | **1053.4** | **1715.5** | **322.9** | **321.9** | **16.7 / 16.8** | **1041** | **101** |
| **E** | **178.1** | **1585.4** | **1814.7** | **467.0** | **466.3** | **16.7 / 16.8** | **1041** | **101** |

`mountedVertexCount` **1555**, `rebuildCount` **0** во всех режимах.

## 6. Честное сравнение с v0.1 (навигация без styling API)

Источник v0.1: **`reports/poincare-v0.1.json`** (spring-spike4, тот же граф hubs hide).

| Метрика | v0.1 | v0.2 Mode A (median) | Δ |
|---------|-----:|---------------------:|---|
| `initialMountMs` | **208.6** | **168.7** | **−19%** (~**−40 ms**) |
| AAC → ARAC `ms` | **786.9** | **1019.6** | **+30%** (~**+233 ms**) |
| ARAC → DLBF `ms` | **1399.5** | **1662.0** | **+19%** (~**+263 ms**) |

На DLBF v0.1 `visibleEdgePaths` **101**; v0.2 Mode A `visibleEdges` **101**. v0.1 `aacToDlbf` — это переход **ARAC → DLBF** (не цепочка AAC→ARAC→DLBF).

**Почему goto медленнее в v0.2 Mode A:** дополнительный контур **node-shape-layer** + **graph-edge** оверлей и разрешение стилей на переходах (даже в «пустом» classic без пользовательских style fn). v0.1 spring-spike4 измерялся без этого слоя.

## 7. Демонстрации и тесты

- `demos/style-playground`, `themes-four`, `code-explorer`, `tree-of-life`, `multi-instance`.  
- `tests/browser/demos-and-visual.spec.ts` — снимок **`#stage`** с **`text.caption`** в DOM (проверка видимости), затем скрытие подписей (`text`, `#labels`, pill-rect) перед PNG, чтобы геометрия не зависела от растеризации шрифтов (GHA vs local). Порог: **`maxDiffPixelRatio: 0.00012`**, **`maxDiffPixels: 80`** (ниже минимального попарного diff фигур на baselines). Проверка: `npm run verify:visual-pairs` (40 пар shape + 30 пар theme).  
- **0** viewer `error` на tree-of-life / code-explorer.  
- `npm run typecheck` включает **`tsconfig.demos.json`**.  
- `npm run ci` — полный прогон.

## 8. Отложено

WebGL/Canvas/HTML renderers, не-geodesic рёбра, self-loops, React/Vue обёртки.

## 9. Воспроизведение

```bash
npm ci && npm run build
npm run bench:styling   # → reports/poincare-styling-bench.json
npm run test:browser
```