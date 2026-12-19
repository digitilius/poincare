import '@digitilius/poincare/style.css'
import { PoincareViewer, type PoincareGraphInput, type PoincareViewOptions } from '@digitilius/poincare'
import { convertSpringGraph } from './convert-graph.js'
import { hubPolicyForUrlMode } from './spring-hub-policy.js'

const AAC = 'org.springframework.context.support.AbstractApplicationContext'

function parseView(): Partial<PoincareViewOptions> {
  const p = new URLSearchParams(location.search)
  const edges = p.get('edges')
  const labels = p.get('labels')
  const nodes = p.get('nodes')
  const hubs = p.get('hubs')
  return {
    edges: edges === 'all' || edges === 'tree' || edges === 'none' ? edges : 'focus',
    labels: labels === 'default' || labels === 'off' ? labels : 'priority',
    nodes: nodes === 'culled' ? 'culled' : 'all',
    hubs: hubs === 'show' ? 'show' : 'hide',
  }
}

function simpleName(id: string, label: string): string {
  return label || id.split('.').pop() || id
}

function buildSearchResolver(graph: PoincareGraphInput) {
  const byId = new Map(graph.nodes.map((n) => [n.id, n]))
  const byLabel = new Map<string, string[]>()
  for (const n of graph.nodes) {
    const k = simpleName(n.id, n.label).toLowerCase()
    if (!byLabel.has(k)) byLabel.set(k, [])
    byLabel.get(k)!.push(n.id)
  }
  return (query: string): string | null => {
    const q = query.trim()
    if (!q) return null
    if (byId.has(q)) return q
    const lower = q.toLowerCase()
    if (byLabel.has(lower)) {
      const ids = byLabel.get(lower)!
      return ids.length === 1 ? ids[0]! : ids.sort()[0]!
    }
    const partial = graph.nodes
      .filter((n) => n.id.toLowerCase().includes(lower) || n.label.toLowerCase().includes(lower))
      .map((n) => n.id)
      .sort()
    return partial[0] ?? null
  }
}

declare global {
  interface Window {
    poincareDemo: {
      navigate: (id: string) => Promise<void>
      back: () => Promise<void>
      getFocusId: () => string
      getLastMechanism: () => string | null
      getRebuildCount: () => number
      getMountedCount: () => number
      getNeighborhood: () => ReturnType<PoincareViewer['getNeighborhood']>
      canHistoryBack: () => boolean
    }
    poincareResults: Record<string, unknown>
  }
}

const stage = document.getElementById('stage')!
const panelList = document.getElementById('neighbor-list')!
const searchEl = document.getElementById('search') as HTMLInputElement
const hubsSel = document.getElementById('sel-hubs') as HTMLSelectElement

let viewer: PoincareViewer
let resolveSearch: (q: string) => string | null

function renderPanel() {
  const hood = viewer.getNeighborhood()
  panelList.replaceChildren()
  const rows = [...hood.incoming, ...hood.outgoing, ...hood.both, ...hood.undirected]
  for (const row of rows) {
    const li = document.createElement('li')
    const btn = document.createElement('button')
    btn.textContent = row.label
    btn.dataset.nodeId = row.id
    btn.disabled = !row.mounted || row.id === viewer.getFocusId()
    btn.onclick = () => void viewer.focus(row.id)
    li.appendChild(btn)
    panelList.appendChild(li)
  }
}

async function boot() {
  const view = parseView()
  hubsSel.value = view.hubs ?? 'hide'

  const [gRes, mRes] = await Promise.all([fetch('./public/data.graph.json'), fetch('./public/data.meta.json')])
  const raw = await gRes.json()
  const meta = await mRes.json()
  const graph = convertSpringGraph(raw)
  resolveSearch = buildSearchResolver(graph)

  const hubPolicy = hubPolicyForUrlMode(new URLSearchParams(location.search).get('hubs'))
  viewer = new PoincareViewer({
    container: stage,
    graph,
    initialFocus: meta.sessionTreeRoot ?? AAC,
    mount: {
      sessionRootId: meta.sessionTreeRoot ?? AAC,
      hubPolicy,
      restrictToSessionComponent: true,
    },
    view,
    width: 900,
    height: 900,
  })

  viewer.on('neighborhoodChanged', () => renderPanel())
  viewer.on('focusChanged', () => renderPanel())

  await viewer.ready

  window.poincareResults = {
    focusId: viewer.getFocusId(),
    rebuildCount: viewer.getDiagnostics().rebuildCount,
    mountedVertexCount: viewer.getDiagnostics().mountedNodeCount,
  }
  document.body.setAttribute('data-poincare-done', '1')

  window.poincareDemo = {
    navigate: (id) => viewer.focus(id),
    back: () => viewer.back(),
    getFocusId: () => viewer.getFocusId(),
    getLastMechanism: () => viewer.getDiagnostics().lastMechanism,
    getRebuildCount: () => viewer.getDiagnostics().rebuildCount,
    getMountedCount: () => viewer.getDiagnostics().mountedNodeCount,
    getNeighborhood: () => viewer.getNeighborhood(),
    canHistoryBack: () => viewer.getHistory().back.length > 0,
  }

  renderPanel()

  hubsSel.onchange = () => {
    void viewer.setOptions({ hubs: hubsSel.value as 'show' | 'hide' }).then(() => {
      window.poincareResults.mountedVertexCount = viewer.getDiagnostics().mountedNodeCount
      window.poincareResults.rebuildCount = viewer.getDiagnostics().rebuildCount
      renderPanel()
    })
  }

  searchEl.onkeydown = (e) => {
    if (e.key !== 'Enter') return
    const id = resolveSearch(searchEl.value)
    if (id) void viewer.focus(id)
  }

  document.getElementById('btn-back')!.onclick = () => void viewer.back()
}

boot().catch((e) => {
  document.body.setAttribute('data-poincare-error', '1')
  window.poincareResults = { error: e instanceof Error ? e.message : String(e) }
})