import '@digitilius/poincare/style.css'
import {
  PoincareViewer,
  type EdgeStyleFn,
  type NodeRenderContext,
  type NodeRenderer,
  type NodeStyleFn,
  type PoincareGraphInput,
  type PoincareStyleInput,
  type PoincareThemeName,
} from '@digitilius/poincare'
import { convertSpringGraph } from './convert-graph.js'
import { springH4HubPolicy } from './spring-hub-policy.js'
import { springEdgeStyle, springNodeStyle } from './spring-styling.js'

const AAC = 'org.springframework.context.support.AbstractApplicationContext'
type BenchMode = 'A' | 'B' | 'C' | 'D' | 'E'

declare global {
  interface Window {
    __pncViewerErrors: string[]
    codeExplorerDemo: {
      viewer: PoincareViewer
      navigate: (id: string) => Promise<unknown>
      countVisible: () => { nodes: number; edges: number }
    }
    poincareStylingBench?: {
      mountMode: (mode: BenchMode) => Promise<ReturnType<typeof benchSnapshot>>
      bootSnapshot: () => ReturnType<typeof benchSnapshot>
      navigate: (id: string) => Promise<{ ms: number; rebuildCount: number }>
      themeSwitchAndResolve: () => Promise<{
        themeSwitchMs: number
        styleResolveMs: number
        rafIntervalP50Ms: number
        rafIntervalP95Ms: number
      }>
      measureStyleResolve: () => number
      sampleRafIntervals: (durationMs?: number) => Promise<{ p50: number; p95: number }>
      getDiagnostics: () => ReturnType<PoincareViewer['getDiagnostics']>
    }
    poincareResults: Record<string, unknown>
  }
}

const params = new URLSearchParams(location.search)
const benchMode = params.get('bench') === '1'
const initialBenchMode = (params.get('mode')?.toUpperCase() as BenchMode) || 'A'

const stage = document.getElementById('stage')!
const hubsEl = document.getElementById('hubs') as HTMLInputElement
const lodEl = document.getElementById('lod') as HTMLInputElement
const statEl = document.getElementById('stat')!

let graphData!: PoincareGraphInput
let sessionRoot = AAC
let viewer!: PoincareViewer
let rendererErrorCount = 0

const benchDotRenderer: NodeRenderer = {
  mount(host, ctx) {
    const c = document.createElementNS('http://www.w3.org/2000/svg', 'circle')
    c.setAttribute('class', 'bench-custom-node')
    c.setAttribute('r', '0.018')
    host.appendChild(c)
    benchDotRenderer.update(host, ctx)
  },
  update(host, ctx: NodeRenderContext) {
    const c = host.querySelector('circle') as SVGCircleElement | null
    if (c) c.setAttribute('fill', ctx.style.fill || '#ff6bcb')
  },
  dispose(host) {
    host.replaceChildren()
  },
}

function visibleCounts() {
  const svg = stage.querySelector('svg')
  if (!svg) return { nodes: 0, edges: 0 }

  const hypertreeNodes = [...svg.querySelectorAll('[id$="-nodes"] circle, #nodes circle')].filter((c) => {
    return c.getBoundingClientRect().width >= 0.5
  }).length

  const shapeLayerNodes = [...stage.querySelectorAll('g.pnc-node-shapes g.pnc-node-g[data-graph-id]')].filter((g) => {
    const custom = g.querySelector('.poincare-node-custom')
    if (custom && window.getComputedStyle(custom).display !== 'none' && custom.childElementCount > 0) return true
    const shape = g.querySelector('.poincare-node-shape')
    if (!shape || window.getComputedStyle(shape).display === 'none') return false
    if (Number(window.getComputedStyle(shape).opacity) === 0) return false
    const r = shape.getBoundingClientRect()
    return r.width + r.height >= 0.5
  }).length

  const nodes = shapeLayerNodes > 0 ? shapeLayerNodes : hypertreeNodes
  const paths = [...stage.querySelectorAll('g.graph-edges path, [id$="-graph-edges"] path')].filter((p) => {
    const style = window.getComputedStyle(p)
    if (style.display === 'none' || Number(style.opacity) === 0) return false
    return (p as SVGPathElement).getTotalLength() > 0
  }).length
  return { nodes, edges: paths }
}

function wireViewerErrors(v: PoincareViewer) {
  v.on('error', ({ error }) => {
    rendererErrorCount += 1
    window.__pncViewerErrors.push(error.message)
  })
}

function benchAnimOffStyle(): PoincareStyleInput {
  return { semanticZoom: { enabled: false }, animation: { disableOptional: true } }
}

function modeMountConfig(mode: BenchMode): {
  theme: PoincareThemeName
  style: PoincareStyleInput
  afterCreate?: (v: PoincareViewer) => void
} {
  switch (mode) {
    case 'A':
      return { theme: 'classic', style: benchAnimOffStyle() }
    case 'B':
      return { theme: 'dark', style: benchAnimOffStyle() }
    case 'C':
      return {
        theme: 'classic',
        style: benchAnimOffStyle(),
        afterCreate: (v) => {
          v.setNodeStyle(springNodeStyle as NodeStyleFn)
          v.setEdgeStyle(springEdgeStyle as EdgeStyleFn)
        },
      }
    case 'D':
      return {
        theme: 'classic',
        style: {
          animation: { disableOptional: true },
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
        },
      }
    case 'E':
      return {
        theme: 'classic',
        style: {
          ...benchAnimOffStyle(),
          nodes: { renderer: 'bench-dot', shape: 'circle' },
        },
        afterCreate: (v) => {
          v.registerNodeRenderer('bench-dot', benchDotRenderer)
        },
      }
    default:
      return { theme: 'classic', style: benchAnimOffStyle() }
  }
}

async function mountBenchViewer(mode: BenchMode): Promise<PoincareViewer> {
  if (viewer) {
    viewer.destroy()
    stage.replaceChildren()
  }
  rendererErrorCount = 0
  const cfg = modeMountConfig(mode)
  const v = new PoincareViewer({
    container: stage,
    graph: graphData,
    initialFocus: sessionRoot,
    mount: { sessionRootId: sessionRoot, hubPolicy: springH4HubPolicy, restrictToSessionComponent: true },
    view: { edges: 'focus', labels: 'priority', nodes: 'all', hubs: 'hide' },
    theme: cfg.theme,
    style: cfg.style,
    width: 900,
    height: 900,
  })
  wireViewerErrors(v)
  cfg.afterCreate?.(v)
  await v.ready
  viewer = v
  document.body.dataset.benchMode = mode
  document.body.dataset.benchReady = '1'
  return v
}

function benchSnapshot() {
  const d = viewer.getDiagnostics()
  const v = visibleCounts()
  return {
    mode: document.body.dataset.benchMode ?? '',
    initialMountMs: d.initialMountMs,
    rebuildCount: d.rebuildCount,
    rendererErrorCount,
    mountedVertexCount: d.mountedNodeCount,
    visibleNodes: v.nodes,
    visibleEdges: v.edges,
  }
}

async function createDemoViewer(): Promise<PoincareViewer> {
  const v = new PoincareViewer({
    container: stage,
    graph: graphData,
    initialFocus: sessionRoot,
    mount: { sessionRootId: sessionRoot, hubPolicy: springH4HubPolicy, restrictToSessionComponent: true },
    view: { edges: 'focus', labels: 'priority', nodes: 'all', hubs: hubsEl.checked ? 'hide' : 'show' },
    width: 900,
    height: 900,
  })
  wireViewerErrors(v)
  v.setNodeStyle(springNodeStyle)
  v.setEdgeStyle(springEdgeStyle)
  if (lodEl.checked) {
    v.updateStyle({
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
  v.refreshStyles()
  await v.ready
  return v
}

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

function setupBenchApi() {
  window.poincareStylingBench = {
    async mountMode(mode) {
      await mountBenchViewer(mode)
      return benchSnapshot()
    },
    bootSnapshot: benchSnapshot,
    async navigate(id) {
      const t0 = performance.now()
      await viewer.focus(id)
      return { ms: performance.now() - t0, rebuildCount: viewer.getDiagnostics().rebuildCount }
    },
    async themeSwitchAndResolve() {
      const t0 = performance.now()
      viewer.setTheme('light')
      let styleResolveMs = measureStyleResolveOnce()
      viewer.setTheme('minimal')
      styleResolveMs += measureStyleResolveOnce()
      const themeSwitchMs = performance.now() - t0
      const raf = await sampleRafIntervals(420)
      return {
        themeSwitchMs,
        styleResolveMs,
        rafIntervalP50Ms: raf.p50,
        rafIntervalP95Ms: raf.p95,
      }
    },
    measureStyleResolve: measureStyleResolveOnce,
    sampleRafIntervals,
    getDiagnostics() {
      return viewer.getDiagnostics()
    },
  }
}

function measureStyleResolveOnce(): number {
  const t0 = performance.now()
  viewer.refreshStyles()
  return performance.now() - t0
}

function sampleRafIntervals(durationMs = 400): Promise<{ p50: number; p95: number }> {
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
}

window.__pncViewerErrors = []

const [gRes, mRes] = await Promise.all([fetch('/data.graph.json'), fetch('/data.meta.json')])
graphData = convertSpringGraph(await gRes.json())
const meta = await mRes.json()
sessionRoot = meta.sessionTreeRoot ?? AAC

if (benchMode) {
  await mountBenchViewer(initialBenchMode)
  setupBenchApi()
} else {
  viewer = await createDemoViewer()
  viewer.on('focusChanged', syncStat)
  syncStat()
  hubsEl.onchange = () => {
    void viewer.setOptions({ hubs: hubsEl.checked ? 'hide' : 'show' }).then(syncStat)
  }
  lodEl.onchange = () => {
    viewer.updateStyle({ semanticZoom: { enabled: lodEl.checked } })
    viewer.refreshStyles()
  }
}

document.body.dataset.done = '1'

window.codeExplorerDemo = {
  get viewer() {
    return viewer
  },
  navigate: (id) => viewer.focus(id),
  countVisible: visibleCounts,
}