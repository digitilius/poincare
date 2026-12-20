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

type SearchHit = { id: string; label: string; mounted: boolean; hiddenHub: boolean }

function buildSearchIndex(graph: PoincareGraphInput) {
  return {
    search(query: string, mounted: Set<string>, hiddenIds: Set<string>): SearchHit[] {
      const q = query.trim().toLowerCase()
      if (!q) return []
      const hits: SearchHit[] = []
      for (const n of graph.nodes) {
        const name = simpleName(n.id, n.label)
        if (n.id.toLowerCase().includes(q) || name.toLowerCase().includes(q)) {
          hits.push({
            id: n.id,
            label: name,
            mounted: mounted.has(n.id),
            hiddenHub: hiddenIds.has(n.id),
          })
        }
      }
      hits.sort((a, b) => a.label.localeCompare(b.label) || a.id.localeCompare(b.id))
      return hits.slice(0, 24)
    },
    resolve(query: string): string | null {
      const q = query.trim()
      if (!q) return null
      const exact = graph.nodes.find((n) => n.id === q)
      if (exact) return exact.id
      const lower = q.toLowerCase()
      const byLabel = graph.nodes.filter((n) => simpleName(n.id, n.label).toLowerCase() === lower)
      if (byLabel.length === 1) return byLabel[0]!.id
      const partial = graph.nodes
        .filter((n) => n.id.toLowerCase().includes(lower) || n.label.toLowerCase().includes(lower))
        .sort((a, b) => a.id.localeCompare(b.id))
      return partial[0]?.id ?? null
    },
  }
}

declare global {
  interface Window {
    poincareDemo: {
      navigate: (id: string) => Promise<unknown>
      back: () => Promise<unknown>
      forward: () => Promise<unknown>
      getFocusId: () => string
      getLastMechanism: () => string | null
      getRebuildCount: () => number
      getMountedCount: () => number
      getNeighborhood: () => ReturnType<PoincareViewer['getNeighborhood']>
      canHistoryBack: () => boolean
      canHistoryForward: () => boolean
      peekHistoryBackTarget: () => string | null
    }
    poincareResults: Record<string, unknown>
  }
}

const stage = document.getElementById('stage')!
const panelList = document.getElementById('neighbor-list')!
const hiddenList = document.getElementById('hidden-hub-list')!
const searchEl = document.getElementById('search') as HTMLInputElement
const dropdown = document.getElementById('search-dropdown')!
const hubsSel = document.getElementById('sel-hubs') as HTMLSelectElement
const btnBack = document.getElementById('btn-back') as HTMLButtonElement
const btnForward = document.getElementById('btn-forward') as HTMLButtonElement

let viewer: PoincareViewer
let searchIndex: ReturnType<typeof buildSearchIndex>
let graphData: PoincareGraphInput
let sessionRoot: string

function mountedSet(): Set<string> {
  return new Set(viewer.getMountedNodeIds())
}

function hiddenHubIds(): Set<string> {
  return new Set(viewer.getNeighborhood().hiddenHubs.map((h) => h.id))
}

function syncChrome() {
  const h = viewer.getHistory()
  btnBack.disabled = h.back.length === 0
  btnForward.disabled = h.forward.length === 0
  const d = viewer.getDiagnostics()
  window.poincareResults = {
    focusId: d.focusId,
    rebuildCount: d.rebuildCount,
    lastMechanism: d.lastMechanism,
    mountedVertexCount: d.mountedNodeCount,
    initialMountMs: d.initialMountMs,
    hubsMode: hubsSel.value,
  }
}

function renderPanel() {
  const hood = viewer.getNeighborhood()
  panelList.replaceChildren()
  for (const row of [...hood.incoming, ...hood.outgoing, ...hood.both, ...hood.undirected]) {
    const li = document.createElement('li')
    const btn = document.createElement('button')
    btn.type = 'button'
    btn.textContent = `${row.label} — ${row.id}`
    btn.dataset.nodeId = row.id
    btn.disabled = !row.mounted
    btn.onclick = () => void pickFocus(row.id)
    li.appendChild(btn)
    panelList.appendChild(li)
  }
  hiddenList.replaceChildren()
  for (const row of hood.hiddenHubs) {
    const li = document.createElement('li')
    li.className = 'hidden-hub'
    const btn = document.createElement('button')
    btn.type = 'button'
    btn.textContent = row.label
    btn.onclick = () => {
      if (confirm(`${row.id} скрыт фильтром хабов. Переключить hubs=show?`)) {
        hubsSel.value = 'show'
        void viewer.setOptions({ hubs: 'show' }).then(() => pickFocus(row.id))
      }
    }
    li.appendChild(btn)
    hiddenList.appendChild(li)
  }
}

function closeDropdown() {
  dropdown.classList.remove('open')
  dropdown.replaceChildren()
}

async function pickFocus(id: string) {
  closeDropdown()
  searchEl.value = ''
  await viewer.focus(id)
  syncChrome()
  renderPanel()
}

function renderSearchDropdown() {
  const hits = searchIndex.search(searchEl.value, mountedSet(), hiddenHubIds())
  dropdown.replaceChildren()
  if (!hits.length) {
    dropdown.classList.toggle('open', !!searchEl.value.trim())
    return
  }
  for (const h of hits) {
    const btn = document.createElement('button')
    const status = h.hiddenHub ? ' [скрытый хаб]' : h.mounted ? '' : ' [вне компоненты]'
    btn.innerHTML = `<strong>${h.label}</strong> <span class="status">${h.id}${status}</span>`
    btn.onclick = () => void pickFocus(h.id)
    dropdown.appendChild(btn)
  }
  dropdown.classList.add('open')
}

function wireViewer(v: PoincareViewer) {
  v.on('neighborhoodChanged', () => renderPanel())
  v.on('focusChanged', () => {
    syncChrome()
    renderPanel()
  })
  v.on('historyChanged', () => syncChrome())
  window.poincareDemo = {
    navigate: (id) => v.focus(id),
    back: () => v.back(),
    forward: () => v.forward(),
    getFocusId: () => v.getFocusId(),
    getLastMechanism: () => v.getDiagnostics().lastMechanism,
    getRebuildCount: () => v.getDiagnostics().rebuildCount,
    getMountedCount: () => v.getDiagnostics().mountedNodeCount,
    getNeighborhood: () => v.getNeighborhood(),
    canHistoryBack: () => v.getHistory().back.length > 0,
    canHistoryForward: () => v.getHistory().forward.length > 0,
    peekHistoryBackTarget: () => v.getHistory().back.at(-1) ?? null,
  }
}

async function createViewer(hubsParam: string, view: Partial<PoincareViewOptions>, focusId?: string) {
  const hubPolicy = hubPolicyForUrlMode(hubsParam)
  const v = new PoincareViewer({
    container: stage,
    graph: graphData,
    initialFocus: focusId ?? sessionRoot,
    mount: { sessionRootId: sessionRoot, hubPolicy, restrictToSessionComponent: true },
    view,
    width: 900,
    height: 900,
  })
  wireViewer(v)
  await v.ready
  return v
}

async function boot() {
  const params = new URLSearchParams(location.search)
  const view = parseView()
  const hubsParam = params.get('hubs') ?? 'hide'
  hubsSel.value = hubsParam === 'show' || hubsParam === 'hide-plus' ? hubsParam : 'hide'

  const [gRes, mRes] = await Promise.all([fetch('/data.graph.json'), fetch('/data.meta.json')])
  const raw = await gRes.json()
  const meta = await mRes.json()
  graphData = convertSpringGraph(raw)
  sessionRoot = meta.sessionTreeRoot ?? AAC
  searchIndex = buildSearchIndex(graphData)

  viewer = await createViewer(hubsParam, view)
  document.body.setAttribute('data-poincare-done', '1')
  syncChrome()
  renderPanel()

  hubsSel.onchange = () => {
    if (hubsSel.value === 'hide-plus') {
      params.set('hubs', 'hide-plus')
      location.search = params.toString()
      return
    }
    void viewer.setOptions({ hubs: hubsSel.value === 'show' ? 'show' : 'hide' }).then(() => {
      syncChrome()
      renderPanel()
      params.set('hubs', hubsSel.value)
      history.replaceState(null, '', `?${params}`)
    })
  }

  searchEl.addEventListener('input', () => renderSearchDropdown())
  searchEl.addEventListener('focus', () => {
    if (searchEl.value.trim()) renderSearchDropdown()
  })
  searchEl.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeDropdown()
    if (e.key !== 'Enter') return
    e.preventDefault()
    const id = searchIndex.resolve(searchEl.value)
    if (id) void pickFocus(id)
  })
  document.addEventListener('click', (ev) => {
    if (!dropdown.contains(ev.target as Node) && ev.target !== searchEl) closeDropdown()
  })

  btnBack.onclick = () => void viewer.back()
  btnForward.onclick = () => void viewer.forward()
}

boot().catch((e) => {
  document.body.setAttribute('data-poincare-error', '1')
  window.poincareResults = { error: e instanceof Error ? e.message : String(e) }
})