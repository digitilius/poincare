# @digitilius/poincare (Digitilius Poincaré)

Hyperbolic graph viewer on the Poincaré disk, wrapping vendored [`d3-hypertree`](https://github.com/glouwa/d3-hypertree) @ `b0fd56441df9d8aa2b4dab170c35d52bc7b32daf`.

**Not published to npm** — consume via `npm pack` / git install.

Requires **Node ≥ 20.19**.

## Install & build

```bash
npm ci
npm run vendor    # if vendor tarball missing
npm run build
```

## Test

```bash
npm run typecheck
npm run test:unit
npm run test:browser
npm run pack:smoke
```

## Demos

```bash
npx vite --config demos/spring-spike4/vite.config.ts
npx vite --config demos/hierarchy/vite.config.ts
npx vite --config demos/concept-graph/vite.config.ts
```

## Minimal usage

```ts
import { PoincareViewer } from '@digitilius/poincare'
import '@digitilius/poincare/style.css'

const viewer = new PoincareViewer({
  container: document.getElementById('stage')!,
  graph: { nodes: [...], edges: [...] },
  initialFocus: 'node-id',
  view: { edges: 'focus', hubs: 'show', labels: 'priority', nodes: 'all' },
})

await viewer.ready
await viewer.focus('other-id')
```

## License

Original Digitilius code: **PolyForm Small Business License 1.0.0** (`LICENSE`).  
`d3-hypertree` and bundled dependencies: see `NOTICE`, `THIRD_PARTY_LICENSES`, and `licenses/`.