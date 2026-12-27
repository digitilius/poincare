# @digitilius/poincare (Digitilius Poincaré)

Hyperbolic graph viewer on the Poincaré disk, wrapping vendored [`d3-hypertree`](https://github.com/glouwa/d3-hypertree) at commit `b0fd56441df9d8aa2b4dab170c35d52bc7b32daf` (PolyForm Small Business 1.0.0). Spike 4 navigation semantics (mode C goto / component rebuild) are implemented in `PoincareViewer`.

[![AI Models Universe demo of Digitilius Poincaré](https://github.com/digitilius/poincare/releases/download/v0.2.0/poincare-ai-models-demo.gif)](https://poincare.digitilius.online/gallery/ai-models/)

## Install

```bash
npm install @digitilius/poincare
```

The package is published on [npm](https://www.npmjs.com/package/@digitilius/poincare). Source is available under the [PolyForm Small Business License 1.0.0](https://polyformproject.org/licenses/small-business/1.0.0/).

Requires **Node ≥ 20.19** (for developing from source).

## Install & build

```bash
npm ci
cd vendor && sha256sum -c d3-hypertree.sha256   # verify pinned tarball (CI uses this; skip npm run vendor in CI)
npm run build
```

`npm run vendor` re-fetches the hypertree tarball locally when you intentionally refresh the pin.

## Test & benchmark

```bash
npm run typecheck
npm run test:unit
npm run test:browser   # builds demos; Playwright on Chromium
npm run pack:smoke     # npm pack consumer import
npm run bench          # headless compare vs star-tree-temp Spike 4 @ ee4f622 (local; writes reports/*.json)
npm run bench-styling  # 5-mode styling benchmark → reports/poincare-styling-bench.json
npm run ci             # typecheck + build + unit + browser + pack:smoke
```

## Public API (`@digitilius/poincare`)

| Export | Role |
|--------|------|
| `PoincareViewer` | Viewer: navigation, hyperbolic **scale** (`getScale`, `getScaleBounds`, `setScale`, `resetScale`, `scaleChanged`), `setOptions`, selection, **styling** (`setTheme`, `setStyle`, `updateStyle`, `resetStyle`, `exportStyle` / `importStyle`, `setNodeStyle`, `setEdgeStyle`, `registerNodeRenderer`, …), `getDiagnostics`, events |
| `DEFAULT_VIEW_OPTIONS` | Default `PoincareViewOptions` object |
| `validateGraph` | Normalize / validate `PoincareGraphInput` |
| `sanitizeImageUrl` | Safe `data:` / `https:` image URLs for node `image` style |
| `PoincareError` | Typed errors (`FOCUS_HIDDEN_HUB`, `DESTROYED`, `SESSION_ROOT_FILTERED`, …) |

Types: `PoincareGraphInput`, `PoincareViewOptions`, `PoincareScaleBounds`, `PoincareScaleOptions`, `PoincareStyleInput`, `PoincareThemeName`, `NodeShape`, `NodeRenderer`, `SemanticZoomStyle`, `PoincareDiagnostics` (includes `styleEpoch`, `theme`), styling context types.

Themes: `classic`, `light`, `dark`, `minimal`. Node shapes: `circle`, `square`, `diamond`, `triangle`, `rounded-rect`.

```ts
import { PoincareViewer, DEFAULT_VIEW_OPTIONS, validateGraph } from '@digitilius/poincare'
import '@digitilius/poincare/style.css'

const graph = validateGraph({ nodes: [...], edges: [...] })

const viewer = new PoincareViewer({
  container: document.getElementById('stage')!,
  graph,
  initialFocus: 'node-id',
  mount: {
    sessionRootId: 'optional-root',
    restrictToSessionComponent: true,
    hubPolicy: {
      isHub: ({ node, graph }) => graph.edges.filter(e => e.source === node.id || e.target === node.id).length > 50,
    },
  },
  view: { ...DEFAULT_VIEW_OPTIONS, hubs: 'hide' },
  theme: 'dark',
  style: {
    nodes: { shape: 'diamond', radius: 0.03 },
    semanticZoom: { enabled: true, metric: 'diskRadius', detailedThreshold: 0.35, nearThreshold: 0.72 },
  },
})

await viewer.ready
viewer.setNodeStyle((node, ctx) => (ctx.degree > 10 ? { strokeWidth: 2 } : {}))
viewer.updateStyle({ edges: { arrowEnd: true } })
const result = await viewer.focus('other-id') // PoincareFocusResult | mechanism c-goto / c-rebuild
await viewer.setOptions({ labels: 'off', hubs: 'show' })

viewer.on('scaleChanged', ({ scale, min, max }) => console.log(scale, min, max))
await viewer.setScale(viewer.getScale() * 1.2, { animate: true })
await viewer.setScale(viewer.getScaleBounds().initial, { animate: true }) // fit
viewer.resetScale()

viewer.destroy()
```

### `hubPolicy` (demo pattern)

Hubs are **not** removed from the input graph. When `view.hubs === 'hide'`, nodes marked by `mount.hubPolicy.isHub` are omitted from the mounted subgraph; focusing a hidden hub throws `FOCUS_HIDDEN_HUB`. The **spring-spike4** demo supplies Spring-specific rules (H4 / hide-plus): see `demos/spring-spike4/spring-hub-policy.ts`.

## Demos

| Demo | Purpose |
|------|---------|
| `demos/spring-spike4` | Spring Framework class graph (~1.5k nodes), Spike 4 parity UI: search, back/forward, hubs hide/show, neighborhood panel |
| `demos/hierarchy` | Small tree for layout smoke |
| `demos/concept-graph` | Multi-component graph, weak-component restriction, cross-component focus rebuild |
| `demos/style-playground` | Interactive styling controls, datasets, live telemetry, JSON import/export |
| `demos/themes-four` | Four themes × five node shapes (visual regression target) |
| `demos/code-explorer` | Spring dependency graph with demo-side package styling and semantic zoom |
| `demos/tree-of-life` | Taxonomy fixture, clade colors, raster icons, custom node renderer |
| `demos/multi-instance` | Side-by-side viewers; destroy / re-init isolation |

```bash
npx vite demos/style-playground
npx vite demos/themes-four
npx vite demos/code-explorer
npx vite demos/tree-of-life
npx vite demos/multi-instance
```

Demos import only `@digitilius/poincare` (no direct `d3-hypertree` references).

## License & attribution

- **Digitilius original code:** [PolyForm Small Business License 1.0.0](LICENSE)
- **Bundled `d3-hypertree` (pin `b0fd564`):** [PolyForm Small Business 1.0.0](licenses/d3-hypertree-LICENSE)
- **Borrowed MIT portions** (from glouwa/d3-hypertree 1.x): [licenses/MIT-LICENSE](licenses/MIT-LICENSE) (Copyright © 2018 Michael Glatzhofer)
- Full notices: [NOTICE](NOTICE), [THIRD_PARTY_LICENSES](THIRD_PARTY_LICENSES)

Russian technical reports: [v0.1 navigation baseline](reports/00-отчёт-v0.1.md) (`reports/poincare-v0.1.json`), [v0.2 styling & rendering](reports/01-отчёт-styling.md) (`reports/poincare-styling-bench.json`).