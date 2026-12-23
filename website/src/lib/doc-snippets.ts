/**
 * Type-checked documentation snippets (verified by scripts/check-snippets.mjs).
 * Export const names ending in _SNIPPET.
 */

export const INSTALL_SNIPPET = `# From the repository root:
git clone https://github.com/digitilius/poincare.git
cd poincare
npm ci
npm run build

# In your application package.json (sibling or path to the built repo):
# "@digitilius/poincare": "file:../poincare"
` as const

export const CONTAINER_CSS_SNIPPET = `import '@digitilius/poincare/style.css'

// HTML: <div id="disk" style="width:640px;height:640px"></div>
` as const

export const GRAPH_DATA_SNIPPET = `import { validateGraph, type PoincareGraphInput } from '@digitilius/poincare'

const graph: PoincareGraphInput = {
  nodes: [
    { id: 'alpha', label: 'Alpha', metadata: { type: 'concept' } },
    { id: 'beta', label: 'Beta' },
    { id: 'gamma', label: 'Gamma' },
  ],
  edges: [
    { id: 'a-b', source: 'alpha', target: 'beta', directed: true, relation: 'refines' },
    { id: 'b-c', source: 'beta', target: 'gamma', directed: false, relation: 'related' },
  ],
}

validateGraph(graph, 'alpha')
` as const

export const INIT_VIEWER_SNIPPET = `import '@digitilius/poincare/style.css'
import { PoincareViewer, type PoincareGraphInput } from '@digitilius/poincare'

const graph: PoincareGraphInput = {
  nodes: [{ id: 'root', label: 'Root' }, { id: 'child', label: 'Child' }],
  edges: [{ id: 'e1', source: 'root', target: 'child', directed: true, relation: 'contains' }],
}

const container = document.getElementById('disk')!
const viewer = new PoincareViewer({
  container,
  graph,
  initialFocus: 'root',
  view: { edges: 'focus', labels: 'priority', nodes: 'all', hubs: 'show' },
  theme: 'classic',
  width: 640,
  height: 640,
})

await viewer.ready
` as const

export const SCALE_SNIPPET = `const bounds = viewer.getScaleBounds() // { min, max, initial }
const λ = viewer.getScale()

viewer.on('scaleChanged', ({ scale, min, max }) => {
  console.log('λ', scale, 'range', min, '–', max)
})

// Slider / live drag: instant update (no animation queue)
void viewer.setScale(λ * 1.1, { animate: false })

// Buttons / reset: animated zoom
await viewer.setScale(λ / 1.175, { animate: true })
await viewer.resetScale({ animate: true }) // back to bounds.initial (fit)
` as const

export const NAVIGATION_SNIPPET = `await viewer.focus('child')
await viewer.back()
await viewer.forward()

// Jump to a known node without adding a history entry:
await viewer.focus('root', { pushHistory: false })

const result = await viewer.focus('child')
console.log(result.mechanism, result.rebuildCount)
` as const

export const EVENTS_SNIPPET = `viewer.on('focusChanged', (payload) => {
  console.log(payload.focusId, payload.previousFocusId)
})

viewer.on('neighborhoodChanged', (hood) => {
  console.log(hood.incoming.length, hood.missingFromViewCount)
})

viewer.on('historyChanged', (h) => {
  console.log(h.canBack, h.canForward)
})

viewer.on('selectionChange', (s) => {
  console.log(s.selection)
})

viewer.on('optionsChanged', (opts) => {
  console.log(opts.edges, opts.labels)
})

viewer.on('scaleChanged', ({ scale, min, max }) => {
  console.log(scale, min, max)
})

viewer.on('error', ({ error }) => {
  console.error(error)
})

const unsub = viewer.on('ready', () => {
  console.log('ready')
})
unsub()
` as const

export const CLEANUP_SNIPPET = `viewer.destroy()
// Remove the container from the DOM only after destroy().
` as const

export const EXAMPLE_BASIC_SNIPPET = `import '@digitilius/poincare/style.css'
import { PoincareViewer, type PoincareGraphInput } from '@digitilius/poincare'

const graph: PoincareGraphInput = {
  nodes: [
    { id: 'a', label: 'A' },
    { id: 'b', label: 'B' },
    { id: 'c', label: 'C' },
  ],
  edges: [
    { id: 'ab', source: 'a', target: 'b', directed: true, relation: 'link' },
    { id: 'bc', source: 'b', target: 'c', directed: true, relation: 'link' },
  ],
}

const viewer = new PoincareViewer({
  container: document.getElementById('disk')!,
  graph,
  initialFocus: 'a',
  width: 520,
  height: 520,
})

await viewer.ready

viewer.on('selectionChange', ({ selection }) => {
  document.getElementById('sel')!.textContent = selection.join(', ')
})

viewer.on('focusChanged', ({ focusId }) => {
  document.getElementById('focus')!.textContent = focusId
})
` as const

export const EXAMPLE_THEME_SNIPPET = `viewer.setTheme('dark')
viewer.setStyle({
  nodes: { fill: '#3d7eff', stroke: '#1a2744' },
  edges: { stroke: '#607090', width: 1.5 },
  labels: { color: '#e8ecf4' },
})

viewer.setNodeStyle((node, ctx) => {
  if (ctx.isFocused) return { fill: '#ffb020' }
  return undefined
})
` as const

export const EXAMPLE_HUB_SNIPPET = `import { PoincareViewer, type PoincareGraphInput, type PoincareHubPolicy } from '@digitilius/poincare'

const graph: PoincareGraphInput = { nodes: [{ id: 'hub', label: 'Hub' }], edges: [] }

const hubPolicy: PoincareHubPolicy = {
  isHub({ node, undirectedDegree }) {
    if (node.id === 'utility-bucket') return true
    return undirectedDegree >= 80
  },
}

const denseViewer = new PoincareViewer({
  container: document.getElementById('disk')!,
  graph,
  mount: { hubPolicy },
  view: { edges: 'tree', labels: 'default', nodes: 'all', hubs: 'hide' },
})
` as const

export const EXAMPLE_SEMANTIC_ZOOM_SNIPPET = `viewer.setStyle({
  semanticZoom: {
    enabled: true,
    metric: 'screenRadiusPx',
    detailedThreshold: 14,
    nearThreshold: 6,
    levels: {
      peripheral: { nodes: { radius: 0.65, opacity: 0.85 } },
      detailed: { labels: { visible: true } },
    },
  },
})

viewer.registerNodeRenderer('badge', {
  mount(host, ctx) {
    const circle = document.createElementNS('http://www.w3.org/2000/svg', 'circle')
    circle.setAttribute('r', String(ctx.radius))
    circle.setAttribute('fill', ctx.style.fill)
    host.appendChild(circle)
  },
  update(host, ctx) {
    const circle = host.querySelector('circle')!
    circle.setAttribute('r', String(ctx.radius))
    circle.setAttribute('fill', ctx.style.fill)
  },
})

viewer.updateStyle({ nodes: { renderer: 'badge' } })
` as const

export const EXAMPLE_STYLE_IO_SNIPPET = `const json = viewer.exportStyle()
localStorage.setItem('poincare-style', json)

const saved = localStorage.getItem('poincare-style')
if (saved) viewer.importStyle(saved)
` as const