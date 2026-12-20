import { scopedId } from '../instance/svg-ids.js'
import { graphIdOfNode } from './focus-semantics.js'
import type { ResolvedNodePaint, NodeShape } from '../style/types.js'

const SVG = 'http://www.w3.org/2000/svg'

export interface NodeShapeLayerState {
  instanceId: string
  getPaint: (graphId: string) => ResolvedNodePaint | undefined
}

type HypertreeNode = {
  cache?: { re: number; im: number }
  parent?: unknown
  isOut?: boolean
  dampedDistScale?: number
}

export function createNodeShapeLayer(state: NodeShapeLayerState) {
  let view: {
    parent: { node?: () => Element } | Element
    cache: { unculledNodes?: HypertreeNode[] }
    model: { draw: { node: { scale: (d: HypertreeNode) => number; r: (u: unknown, d: HypertreeNode) => number } } }
    unitdisk: unknown
  }
  let group: SVGGElement
  const gById = new Map<string, SVGGElement>()

  const layerData = (): HypertreeNode[] => view?.cache?.unculledNodes ?? []

  const nodeId = (d: HypertreeNode): string | null => graphIdOfNode(d)

  const transformOf = (d: HypertreeNode): string => {
    if (!view?.model?.draw?.node) return 'translate(0 0) scale(1)'
    const scale = view.model.draw.node.scale(d)
    const c = d.cache!
    return `translate(${c.re} ${c.im}) scale(${scale})`
  }

  const radiusOf = (d: HypertreeNode, paint: ResolvedNodePaint): number => {
    if (!view?.model?.draw?.node) return paint.modelRadius
    const base = paint.modelRadius > 0 ? paint.modelRadius : view.model.draw.node.r(view.unitdisk, d)
    return base * (paint.sizeFactor || 1)
  }

  const attach = () => {
    if (!view?.parent) return
    const parentEl: Element =
      typeof (view.parent as { node?: () => Element }).node === 'function'
        ? (view.parent as { node: () => Element }).node()
        : (view.parent as Element)
    if (!parentEl) return
    group = document.createElementNS(SVG, 'g')
    group.setAttribute('id', scopedId(state.instanceId, 'node-shapes'))
    group.setAttribute('class', 'poincare-node-shapes')
    group.setAttribute('pointer-events', 'none')
    parentEl.appendChild(group)
  }

  const syncElements = () => {
    if (!group) return
    const nodes = layerData()
    const next = new Set<string>()
    for (const d of nodes) {
      const id = nodeId(d)
      if (!id || d.isOut) continue
      const paint = state.getPaint(id)
      if (!paint?.visible) continue
      if (paint.shape === 'circle' && paint.haloWidth <= 0) continue
      next.add(id)
      let g = gById.get(id)
      if (!g) {
        g = document.createElementNS(SVG, 'g')
        g.setAttribute('class', 'pnc-node-g')
        g.setAttribute('data-graph-id', id)
        group.appendChild(g)
        gById.set(id, g)
      }
    }
    for (const [id, g] of gById) {
      if (!next.has(id)) {
        g.remove()
        gById.delete(id)
      }
    }
  }

  const updateTransform = () => {
    if (!group) return
    for (const d of layerData()) {
      const id = nodeId(d)
      if (!id) continue
      const paint = state.getPaint(id)
      const g = gById.get(id)
      if (!g || !paint) continue
      g.setAttribute('transform', transformOf(d))
      const r = radiusOf(d, paint)
      const hr = r + Math.max(0, paint.haloWidth) * 0.0018
      ensureChildren(g, paint.shape)
      const halo = g.querySelector('.poincare-node-halo') as SVGElement
      const shape = g.querySelector('.poincare-node-shape') as SVGElement
      applyLocalShape(halo, paint.shape, hr, paint.haloColor, paint.haloWidth > 0 ? 0.35 : 0)
      applyLocalShape(shape, paint.shape, r, paint.fill, paint.opacity, paint.stroke, paint.strokeWidth)
    }
  }

  const updateStyle = () => {
    syncElements()
    updateTransform()
  }

  return {
    name: 'poincare-node-shapes',
    view: null as unknown,
    args: { hidden: false, hideOnDrag: false, plane: 'content' as const },
    needs: ['data', 'transform', 'style'] as const,
    update: {
      parent: () => attach(),
      data: () => updateStyle(),
      transformation: () => updateTransform(),
      pathes: () => updateTransform(),
      style: () => updateStyle(),
    },
    bindView(ctx: unknown) {
      view = ctx as NonNullable<typeof view>
      ;(this as { view: unknown }).view = ctx
    },
  }
}

function ensureChildren(g: SVGGElement, shape: NodeShape): void {
  let halo = g.querySelector('.poincare-node-halo')
  let sh = g.querySelector('.poincare-node-shape')
  const tag = shape === 'circle' ? 'circle' : 'path'
  if (!halo) {
    halo = document.createElementNS(SVG, tag)
    halo.setAttribute('class', 'poincare-node-halo')
    g.insertBefore(halo, g.firstChild)
  }
  if (!sh) {
    sh = document.createElementNS(SVG, tag)
    sh.setAttribute('class', 'poincare-node-shape')
    g.appendChild(sh)
  }
}

function applyLocalShape(
  el: SVGElement,
  shape: NodeShape,
  r: number,
  fill: string,
  opacity: number,
  stroke?: string,
  strokeWidth?: number,
): void {
  if (shape === 'circle' && el.tagName === 'circle') {
    el.setAttribute('cx', '0')
    el.setAttribute('cy', '0')
    el.setAttribute('r', String(Math.max(0.0001, r)))
  } else {
    el.setAttribute('d', pathForShape(shape, 0, 0, Math.max(0.0001, r)))
  }
  el.setAttribute('fill', fill)
  el.setAttribute('fill-opacity', String(opacity))
  if (stroke && strokeWidth && strokeWidth > 0) {
    el.setAttribute('stroke', stroke)
    el.setAttribute('stroke-width', String(strokeWidth))
  } else {
    el.removeAttribute('stroke')
    el.removeAttribute('stroke-width')
  }
}

function pathForShape(shape: NodeShape, cx: number, cy: number, r: number): string {
  switch (shape) {
    case 'square':
      return `M ${cx - r} ${cy - r} H ${cx + r} V ${cy + r} H ${cx - r} Z`
    case 'diamond':
      return `M ${cx} ${cy - r} L ${cx + r} ${cy} L ${cx} ${cy + r} L ${cx - r} ${cy} Z`
    case 'triangle':
      return `M ${cx} ${cy - r} L ${cx + r} ${cy + r * 0.9} L ${cx - r} ${cy + r * 0.9} Z`
    case 'rounded-rect': {
      const w = r * 1.4
      const h = r * 1.1
      const rx = r * 0.35
      const x = cx - w
      const y = cy - h
      return `M ${x + rx} ${y} H ${x + 2 * w - rx} Q ${x + 2 * w} ${y} ${x + 2 * w} ${y + rx} V ${y + 2 * h - rx} Q ${x + 2 * w} ${y + 2 * h} ${x + 2 * w - rx} ${y + 2 * h} H ${x + rx} Q ${x} ${y + 2 * h} ${x} ${y + 2 * h - rx} V ${y + rx} Q ${x} ${y} ${x + rx} ${y} Z`
    }
    default:
      return `M ${cx - r} ${cy} A ${r} ${r} 0 1 0 ${cx + r} ${cy} A ${r} ${r} 0 1 0 ${cx - r} ${cy} Z`
  }
}

type BoundaryView = {
  model?: {
    draw?: {
      node?: {
        scale: (d: HypertreeNode) => number
        r: (u: unknown, d: HypertreeNode) => number
      }
    }
  }
  unitdisk?: unknown
}

export function boundaryRadiusView(d: HypertreeNode, paint: ResolvedNodePaint, view: BoundaryView): number {
  const draw = view?.model?.draw?.node
  if (!draw) return paint.modelRadius > 0 ? paint.modelRadius : 0.02
  const base = paint.modelRadius > 0 ? paint.modelRadius : draw.r(view.unitdisk, d)
  return base * draw.scale(d) * (paint.sizeFactor || 1)
}