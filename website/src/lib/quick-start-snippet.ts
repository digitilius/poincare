/** Source of truth for the Getting Started code block (verified by scripts/check-snippets.mjs). */
export const QUICK_START_SNIPPET = `import '@digitilius/poincare/style.css'
import { PoincareViewer, type PoincareGraphInput } from '@digitilius/poincare'

const graph: PoincareGraphInput = {
  nodes: [
    { id: 'a', label: 'Alpha' },
    { id: 'b', label: 'Beta' },
  ],
  edges: [{ id: 'ab', source: 'a', target: 'b', directed: true, relation: 'links' }],
}

const container = document.getElementById('disk')!
const viewer = new PoincareViewer({
  container,
  graph,
  initialFocus: 'a',
  view: { edges: 'focus', labels: 'priority', nodes: 'all', hubs: 'show' },
  theme: 'classic',
  width: 640,
  height: 640,
})

await viewer.ready
viewer.on('focusChanged', (payload) => {
  console.log('focus', payload.focusId)
})
// Call viewer.destroy() before removing the container from the DOM.
` as const

export const QUICK_START_NPM_NOTE =
  '@digitilius/poincare is not published to npm yet. Clone the repository, build the library from the repo root (`npm ci && npm run build`), then depend on it via `"@digitilius/poincare": "file:.."` in your app until an official package is available.'