import '@digitilius/poincare/style.css'
import {
  PoincareViewer,
  type NodeRenderContext,
  type NodeRenderer,
  type PoincareGraphInput,
  type PoincareNode,
  type NodeStyleContext,
} from '@digitilius/poincare'
import graph from '../../fixtures/tree-of-life.json'
import { CLADE_ICON, cladeColor } from './taxon-images.js'

const graphInput = graph as PoincareGraphInput

declare global {
  interface Window {
    __pncViewerErrors: string[]
    treeOfLifeDemo: {
      viewer: PoincareViewer
      leafIconCount: () => number
      visibleLeafImageCount: () => number
      customRendererMounted: () => number
    }
  }
}

window.__pncViewerErrors = []

function cladeOf(node: PoincareNode): string {
  const m = node.metadata as { clade?: string } | undefined
  return m?.clade ?? 'root'
}

const taxonRenderer: NodeRenderer = {
  mount(host, ctx) {
    host.dataset.taxonRenderer = 'mounted'
    const ring = document.createElementNS('http://www.w3.org/2000/svg', 'circle')
    ring.setAttribute('class', 'tol-taxa-ring')
    ring.setAttribute('r', '0.022')
    ring.setAttribute('fill', 'none')
    ring.setAttribute('stroke-width', '0.004')
    host.appendChild(ring)
    const glyph = document.createElementNS('http://www.w3.org/2000/svg', 'text')
    glyph.setAttribute('class', 'tol-taxa-glyph')
    glyph.setAttribute('text-anchor', 'middle')
    glyph.setAttribute('dominant-baseline', 'central')
    glyph.setAttribute('font-size', '0.018')
    host.appendChild(glyph)
    taxonRenderer.update(host, ctx)
  },
  update(host, ctx: NodeRenderContext) {
    const { node, style } = ctx
    const clade = cladeOf(node)
    const ring = host.querySelector('.tol-taxa-ring') as SVGCircleElement | null
    const glyph = host.querySelector('.tol-taxa-glyph') as SVGTextElement | null
    if (ring) {
      ring.setAttribute('stroke', style.stroke)
      ring.style.opacity = String(style.opacity)
    }
    if (glyph) {
      glyph.textContent = node.label.slice(0, 1).toUpperCase()
      glyph.setAttribute('fill', cladeColor(clade))
    }
  },
  dispose(host) {
    host.replaceChildren()
    delete host.dataset.taxonRenderer
  },
}

const stage = document.getElementById('stage')!
const viewer = new PoincareViewer({
  container: stage,
  graph: graphInput,
  initialFocus: 'life',
  mount: { sessionRootId: 'life' },
  view: { edges: 'tree', labels: 'priority', nodes: 'all', hubs: 'show' },
  theme: 'dark',
  style: {
    animation: { duration: 280 },
    semanticZoom: {
      enabled: true,
      metric: 'diskRadius',
      detailedThreshold: 0.28,
      nearThreshold: 0.62,
      hysteresis: 0.04,
      levels: {
        peripheral: { labels: { visible: false, maxChars: 8 }, nodes: { imageVisible: false } },
        near: { labels: { visible: true, maxChars: 14 }, nodes: { imageVisible: true } },
        detailed: { labels: { visible: true, maxChars: 32 }, nodes: { imageVisible: true, radius: 0.032 } },
      },
    },
    rules: {
      nodes: [
        {
          match: { metadataKey: 'clade', metadataValue: 'animalia' },
          style: { fill: '#3d2814', stroke: '#e67e22' },
        },
        {
          match: { metadataKey: 'clade', metadataValue: 'plants' },
          style: { fill: '#14281a', stroke: '#27ae60' },
        },
        {
          match: { metadataKey: 'clade', metadataValue: 'fungi' },
          style: { fill: '#281428', stroke: '#9b59b6' },
        },
      ],
      edges: [],
    },
  },
  width: 920,
  height: 920,
})

viewer.registerNodeRenderer('taxon', taxonRenderer)

viewer.setNodeStyle((node, ctx: NodeStyleContext) => {
  const clade = cladeOf(node)
  const leaf = Boolean((node.metadata as { leaf?: boolean })?.leaf)
  const patch: Record<string, unknown> = {
    renderer: ctx.lod === 'peripheral' ? 'default' : 'taxon',
    fill: cladeColor(clade),
    shape: leaf ? 'rounded-rect' : 'circle',
    opacity: ctx.isPeripheral ? 0.55 : 1,
  }
  if (leaf && ctx.lod !== 'peripheral') {
    const icon = CLADE_ICON[clade] ?? CLADE_ICON.root
    patch.image = icon
  }
  return patch
})

viewer.on('error', ({ error }) => {
  window.__pncViewerErrors.push(error.message)
})

await viewer.ready
viewer.refreshStyles()

document.body.dataset.done = '1'

function visibleNodeImages(): SVGImageElement[] {
  return [...document.querySelectorAll('#stage image.poincare-node-image')].filter((img) => {
    const el = img as SVGImageElement
    return el.style.display !== 'none' && Boolean(el.getAttribute('href'))
  }) as SVGImageElement[]
}

window.treeOfLifeDemo = {
  viewer,
  leafIconCount() {
    return visibleNodeImages().length
  },
  visibleLeafImageCount() {
    return visibleNodeImages().length
  },
  customRendererMounted() {
    return document.querySelectorAll('#stage [data-taxon-renderer="mounted"]').length
  },
}