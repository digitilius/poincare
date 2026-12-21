import '@digitilius/poincare/style.css'
import { PoincareViewer, type PoincareGraphInput } from '@digitilius/poincare'
import graph from './graph.json'

const graphInput = graph as PoincareGraphInput

declare global {
  interface Window {
    conceptDemo: {
      viewer: PoincareViewer
      viewerB?: PoincareViewer
      remount: (el: HTMLElement) => Promise<void>
      destroyA: () => void
      nodeCenters: (id: string) => { node: DOMRect | null; shape: DOMRect | null }
      focusEdgeArrowMetrics: (focusId?: string) => Array<{ edgeId: string; endDist: number; nodeR: number }>
    }
  }
}

function createViewer(container: HTMLElement, theme?: 'light' | 'dark' | 'classic' | 'minimal') {
  return new PoincareViewer({
    container,
    graph: graphInput,
    initialFocus: 'a',
    mount: { sessionRootId: 'a' },
    view: { edges: 'focus', labels: 'priority', nodes: 'all', hubs: 'show' },
    theme,
    width: Number(container.dataset.width) ? Number(container.dataset.width) : 800,
    height: Number(container.dataset.height) ? Number(container.dataset.height) : 800,
  })
}

const params = new URLSearchParams(location.search)
const dual = params.get('dual') === '1'
const audit = params.get('audit') === '1'

const container = document.getElementById('stage')!
if (audit) {
  container.dataset.width = '620'
  container.dataset.height = '700'
  container.style.width = '620px'
  container.style.height = '700px'
}

const viewer = createViewer(container, dual ? 'light' : 'classic')

await viewer.ready

let viewerB: PoincareViewer | undefined
if (dual) {
  const elB = document.createElement('div')
  elB.id = 'stage-b'
  container.parentElement?.appendChild(elB)
  viewerB = createViewer(elB, 'dark')
  await viewerB.ready
}

function nodeCenters(id: string) {
  const root = document.querySelector('#stage')!
  const shapes = [...root.querySelectorAll(`g.pnc-node-g[data-graph-id="${CSS.escape(id)}"] .poincare-node-shape`)] as SVGElement[]
  let nodeRect: DOMRect | null = null
  for (const c of root.querySelectorAll(`[id$="-nodes"] circle, #nodes circle`)) {
    const d = (c as unknown as { __data__?: { data?: { data?: { graphId?: string } } } }).__data__
    const gid = d?.data?.data?.graphId || (d?.data as { name?: string } | undefined)?.name
    if (gid === id) {
      nodeRect = c.getBoundingClientRect()
      break
    }
  }
  const shapeRect = shapes[0]?.getBoundingClientRect() ?? null
  return { node: nodeRect, shape: shapeRect }
}

function focusEdgeArrowMetrics(focusId = viewer.getFocusId()) {
  const root = document.querySelector('#stage')!
  const svg = root.querySelector('svg')!
  const paths = [...svg.querySelectorAll('g.graph-edges path, [id$="-graph-edges"] path')] as SVGPathElement[]
  const out: Array<{ edgeId: string; endDist: number; nodeR: number }> = []
  for (const p of paths) {
    const len = p.getTotalLength()
    const end = p.getPointAtLength(len)
    const start = p.getPointAtLength(Math.max(0, len - 2))
    const dx = end.x - start.x
    const dy = end.y - start.y
    const dir = Math.hypot(dx, dy) || 1
    const ex = end.x - (dx / dir) * 0.001
    const ey = end.y - (dy / dir) * 0.001
    const targetId = 'b'
    const { node } = nodeCenters(targetId)
    if (!node) continue
    const cx = node.x + node.width / 2
    const cy = node.y + node.height / 2
    const ctm = svg.getScreenCTM()
    if (!ctm) continue
    const pt = svg.createSVGPoint()
    pt.x = ex
    pt.y = ey
    const sp = pt.matrixTransform(ctm)
    const dist = Math.hypot(sp.x - cx, sp.y - cy)
    const nodeR = Math.min(node.width, node.height) / 2
    out.push({ edgeId: p.getAttribute('data-edge-id') || 'path', endDist: dist, nodeR })
  }
  return out
}

document.body.dataset.done = '1'
window.conceptDemo = {
  viewer,
  viewerB,
  async remount(el: HTMLElement) {
    const v = createViewer(el)
    await v.ready
    this.viewer = v
  },
  destroyA() {
    this.viewer.destroy()
  },
  nodeCenters,
  focusEdgeArrowMetrics,
}