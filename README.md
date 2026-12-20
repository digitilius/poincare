# @digitilius/poincare (Digitilius Poincaré)

Hyperbolic graph viewer on the Poincaré disk, wrapping vendored [`d3-hypertree`](https://github.com/glouwa/d3-hypertree) at commit `b0fd56441df9d8aa2b4dab170c35d52bc7b32daf` (PolyForm Small Business 1.0.0). Spike 4 navigation semantics (mode C goto / component rebuild) are implemented in `PoincareViewer`.

**Not published to npm** — consume via `npm pack`, git dependency, or monorepo path.

Requires **Node ≥ 20.19**.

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
npm run ci             # typecheck + build + unit + browser + pack:smoke
```

## Public API (`@digitilius/poincare`)

| Export | Role |
|--------|------|
| `PoincareViewer` | Main viewer: `ready`, `focus`, `back`, `forward`, `setOptions`, `getNeighborhood`, `getDiagnostics`, `getHistory`, `on` / events |
| `DEFAULT_VIEW_OPTIONS` | Default `PoincareViewOptions` object |
| `validateGraph` | Normalize / validate `PoincareGraphInput` |
| `PoincareError` | Typed errors (`FOCUS_HIDDEN_HUB`, `DESTROYED`, `SESSION_ROOT_FILTERED`, …) |

Types: `PoincareGraphInput`, `PoincareViewOptions`, `PoincareMountPolicy`, `PoincareHubPolicy`, `PoincareNeighborhood`, `PoincareDiagnostics`, `PoincareFocusResult`, event map types.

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
})

await viewer.ready
const result = await viewer.focus('other-id') // PoincareFocusResult | mechanism c-goto / c-rebuild
await viewer.setOptions({ labels: 'off', hubs: 'show' })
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

```bash
npx vite --config demos/spring-spike4/vite.config.ts
npx vite --config demos/hierarchy/vite.config.ts
npx vite --config demos/concept-graph/vite.config.ts
```

Demos import only `@digitilius/poincare` (no direct `d3-hypertree` references).

## License & attribution

- **Digitilius original code:** [PolyForm Small Business License 1.0.0](LICENSE)
- **Bundled `d3-hypertree` (pin `b0fd564`):** [PolyForm Small Business 1.0.0](licenses/d3-hypertree-LICENSE)
- **Borrowed MIT portions** (from glouwa/d3-hypertree 1.x): [licenses/MIT-LICENSE](licenses/MIT-LICENSE) (Copyright © 2018 Michael Glatzhofer)
- Full notices: [NOTICE](NOTICE), [THIRD_PARTY_LICENSES](THIRD_PARTY_LICENSES)

Russian technical report for v0.1: [reports/00-отчёт-v0.1.md](reports/00-отчёт-v0.1.md) (metrics in `reports/baseline-spike4.json` and `reports/poincare-v0.1.json`).