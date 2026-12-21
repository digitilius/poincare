import '@digitilius/poincare/style.css'
import {
  PoincareViewer,
  type EdgeStyleFn,
  type NodeRenderer,
  type NodeStyleFn,
  type PoincareGraphInput,
  type PoincareThemeName,
} from '@digitilius/poincare'
import { convertSpringGraph } from './convert-graph.js'
import { springH4HubPolicy } from './spring-hub-policy.js'
import { springEdgeStyle, springNodeStyle } from './spring-styling.js'

const AAC = 'org.springframework.context.support.AbstractApplicationContext'
const ARAC = 'org.springframework.context.support.AbstractRefreshableApplicationContext'
const DLBF = 'org.springframework.beans.factory.support.DefaultListableBeanFactory'

type BenchMode = 'A' | 'B' | 'C' | 'D' | 'E'

declare global {
  interface Window {
    codeExplorerDemo: {
      viewer: PoincareViewer
      navigate: (id: string) => Promise<unknown>
      countVisible: () => { nodes: number; edges: number }
    }
    poincareStylingBench?: {
      configure: (mode: BenchMode) => void
      measureStyleResolve: () => number
      sampleFrameStyleMs: (durationMs?: number) => Promise<{ p50: number; p95: number }>
      navigate: (id: string) => Promise<{ ms: number; rebuildCount: number }>
      switchTheme: (theme: PoincareThemeName) => number
      getDiagnostics: () => ReturnType<PoincareViewer['getDiagnostics']>
    }
    poincareResults: Record<string, unknown>
  }
}

const params = new URLSearchParams(location.search)
const benchMode = params.get('bench') === '1'

const stage = document.getElementById('stage')!
const hubsEl = document.getElementById('hubs') as HTMLInputElement
const lodEl = document.getElementById('lod') as HTMLInputElement
const statEl = document.getElementById('stat')!

let graphData!: PoincareGraphInput
let sessionRoot = AAC

const benchDotRenderer: NodeRenderer = {
  mount(host) {
    const c = document.createElementNS('http://www.w3.org/2000/svg', 'circle')
    c.setAttribute('class', 'bench-custom-node')
    c.setAttribute('r', '0.018')
    c.setAttribute('fill', '#ff6bcb')
    host.appendChild(c)
  },
  update(host, _node, style) {
    const c = host.querySelector('circle') as SVGCircleElement | null
    if (c) c.setAttribute('fill', style.fill || '#ff6bcb')
  },
  dispose(host) {
    host.replaceChildren()
  },
}

function visibleCounts() {
  const root = stage
  const shapes = root.querySelectorAll('.poincare-node-shape, g.pnc-node-g').length
  const paths = root.querySelectorAll('g.graph-edges path, [id$="-graph-edges"] path').length
  return { nodes: shapes, edges: paths }
}

function applyMode(viewer: PoincareViewer, mode: BenchMode) {
  viewer.setNodeStyle(null)
  viewer.setEdgeStyle(null)
  viewer.unregisterNodeRenderer('bench-dot')
  viewer.resetStyle()
  viewer.setTheme('classic')
  viewer.updateStyle({
    semanticZoom: { enabled: false },
    nodes: { renderer: 'default' },
    animation: { disableOptional: true },
  })

  if (mode === 'A') return

  if (mode === 'B') {
    viewer.setTheme('dark')
    return
  }

  if (mode === 'C') {
    viewer.setNodeStyle(springNodeStyle as NodeStyleFn)
    viewer.setEdgeStyle(springEdgeStyle as EdgeStyleFn)
    return
  }

  if (mode === 'D') {
    viewer.updateStyle({
      semanticZoom: {
        enabled: true,
        metric: 'diskRadius',
        detailedThreshold: 0.32,
        nearThreshold: 0.68,
        hysteresis: 0.05,
        levels: {
          peripheral: { labels: { visible: false }, nodes: { opacity: 0.45 } },
          detailed: { labels: { visible: true }, nodes: { radius: 0.034 } },
        },
      },
    })
    return
  }

  if (mode === 'E') {
    viewer.registerNodeRenderer('bench-dot', benchDotRenderer)
    viewer.updateStyle({ nodes: { renderer: 'bench-dot', shape: 'circle' } })
  }
}

async function createViewer(): Promise<PoincareViewer> {
  const viewer = new PoincareViewer({
    container: stage,
    graph: graphData,
    initialFocus: sessionRoot,
    mount: { sessionRootId: sessionRoot, hubPolicy: springH4HubPolicy, restrictToSessionComponent: true },
    view: { edges: 'focus', labels: 'priority', nodes: 'all', hubs: hubsEl.checked ? 'hide' : 'show' },
    width: 900,
    height: 900,
  })

  if (!benchMode) {
    viewer.setNodeStyle(springNodeStyle)
    viewer.setEdgeStyle(springEdgeStyle)
    if (lodEl.checked) {
      viewer.updateStyle({
        semanticZoom: {
          enabled: true,
          metric: 'diskRadius',
          detailedThreshold: 0.32,
          nearThreshold: 0.68,
          hysteresis: 0.05,
          levels: {
            peripheral: { labels: { visible: false } },
            detailed: { labels: { visible: true, maxChars: 40 } },
          },
        },
      })
    }
    viewer.refreshStyles()
  }
  await viewer.ready
  return viewer
}

const [gRes, mRes] = await Promise.all([fetch('/data.graph.json'), fetch('/data.meta.json')])
graphData = convertSpringGraph(await gRes.json())
const meta = await mRes.json()
sessionRoot = meta.sessionTreeRoot ?? AAC

let viewer = await createViewer()

function syncStat() {
  const d = viewer.getDiagnostics()
  const v = visibleCounts()
  statEl.textContent = `focus: ${d.focusId.split('.').pop()}\nmounted: ${d.mountedNodeCount}\nvisible ~${v.nodes} shapes / ${v.edges} edges\nrebuild: ${d.rebuildCount} · epoch ${d.styleEpoch}`
  window.poincareResults = {
    focusId: d.focusId,
    rebuildCount: d.rebuildCount,
    initialMountMs: d.initialMountMs,
    mountedVertexCount: d.mountedNodeCount,
    visibleNodes: v.nodes,
    visibleEdges: v.edges,
  }
}

hubsEl.onchange = () => {
  void viewer.setOptions({ hubs: hubsEl.checked ? 'hide' : 'show' }).then(syncStat)
}
lodEl.onchange = () => {
  viewer.updateStyle({ semanticZoom: { enabled: lodEl.checked } })
  viewer.refreshStyles()
}

viewer.on('focusChanged', syncStat)
syncStat()

if (benchMode) {
  window.poincareStylingBench = {
    configure(mode) {
      const t0 = performance.now()
      applyMode(viewer, mode)
      return performance.now() - t0
    },
    measureStyleResolve() {
      const t0 = performance.now()
      viewer.refreshStyles()
      return performance.now() - t0
    },
    sampleFrameStyleMs(durationMs = 400) {
      const samples: number[] = []
      let last = performance.now()
      const end = last + durationMs
      return new Promise((resolve) => {
        const tick = () => {
          const now = performance.now()
          samples.push(now - last)
          last = now
          if (now < end) requestAnimationFrame(tick)
          else {
            const sorted = samples.filter((x) => x > 0).sort((a, b) => a - b)
            const p = (q: number) => sorted[Math.min(sorted.length - 1, Math.floor(q * (sorted.length - 1)))] ?? 0
            resolve({ p50: p(0.5), p95: p(0.95) })
          }
        }
        requestAnimationFrame(tick)
      })
    },
    async navigate(id) {
      const t0 = performance.now()
      await viewer.focus(id)
      return { ms: performance.now() - t0, rebuildCount: viewer.getDiagnostics().rebuildCount }
    },
    switchTheme(theme) {
      const t0 = performance.now()
      viewer.setTheme(theme)
      return performance.now() - t0
    },
    getDiagnostics() {
      return viewer.getDiagnostics()
    },
  }
}

document.body.dataset.done = '1'

window.codeExplorerDemo = {
  viewer,
  navigate: (id) => viewer.focus(id),
  countVisible: visibleCounts,
}