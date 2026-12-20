import type { PoincareEdge } from '../types.js'
import { scopedId } from '../instance/svg-ids.js'
import { arrowMarkerUrl } from './graph-edge-markers.js'
import type { ResolvedEdgePaint, ResolvedNodePaint } from '../style/types.js'
import { boundaryRadiusView } from './node-shape-layer.js'
import { trimPathPolyline } from './path-trim.js'
import { graphIdOfNode } from './focus-semantics.js'

export interface ResolvedGraphEdge {
  id: string
  relation: string
  directed: boolean
  source: unknown
  target: unknown
  selected: boolean
  highlighted: boolean
}

export interface GraphEdgeLayerState {
  instanceId: string
  getGraphEdges: () => PoincareEdge[]
  resolveNode: (vertexId: string) => unknown | null
  selected: Set<string>
  highlighted: Set<string>
  getEdgePaint: (edgeId: string) => ResolvedEdgePaint | undefined
  getNodePaint: (graphId: string) => ResolvedNodePaint | undefined
}

const SVG = 'http://www.w3.org/2000/svg'

/** Non-tree graph edges in SVG (Poincaré geodesics between node caches). */
export function createGraphEdgeLayer(state: GraphEdgeLayerState) {
  let view: {
    parent: { node?: () => Element } | Element
    projection: { geodesic: (a: unknown, b: unknown, c: number) => string }
    model: { draw: { link: { curvature?: number } } }
    unitdisk: unknown
  }
  let group: SVGGElement
  const pathById = new Map<string, SVGPathElement>()
  const dataById = new Map<string, ResolvedGraphEdge>()

  const resolve = (): ResolvedGraphEdge[] => {
    const out: ResolvedGraphEdge[] = []
    for (const e of state.getGraphEdges()) {
      const source = state.resolveNode(e.source)
      const target = state.resolveNode(e.target)
      if (!source || !target) continue
      const sn = source as { isOut?: boolean; cache?: unknown }
      const tn = target as { isOut?: boolean; cache?: unknown }
      if (sn.isOut || tn.isOut) continue
      if (!sn.cache || !tn.cache) continue
      out.push({
        id: e.id,
        relation: e.relation ?? 'link',
        directed: e.directed !== false,
        source,
        target,
        selected: state.selected.has(e.source) || state.selected.has(e.target),
        highlighted: state.highlighted.has(e.id),
      })
    }
    return out
  }

  const paintFor = (node: unknown): ResolvedNodePaint | undefined => {
    const id = graphIdOfNode(node)
    return id ? state.getNodePaint(id) : undefined
  }

  const pathD = (edge: ResolvedGraphEdge): string => {
    const s = edge.source as { cache: unknown }
    const t = edge.target as { cache: unknown }
    const raw = view.projection.geodesic(s.cache, t.cache, view.model.draw.link.curvature ?? 1)
    const paint = state.getEdgePaint(edge.id)
    if (!paint) return raw
    const paintS = paintFor(edge.source)
    const paintT = paintFor(edge.target)
    const margin = paint.width * 1.5 + 0.003
    const trimStart =
      paint.arrowStart && paintS
        ? boundaryRadiusView(edge.source as never, paintS, view as never) + margin
        : 0
    const trimEnd =
      paint.arrowEnd && paintT ? boundaryRadiusView(edge.target as never, paintT, view as never) + margin : 0
    if (trimStart <= 0 && trimEnd <= 0) return raw
    const trimmed = trimPathPolyline(raw, trimStart, trimEnd)
    return trimmed || raw
  }

  const attach = () => {
    if (!view?.parent) return
    const parentEl: Element =
      typeof (view.parent as { node?: () => Element }).node === 'function'
        ? (view.parent as { node: () => Element }).node()
        : (view.parent as Element)
    if (!parentEl) return
    group = document.createElementNS(SVG, 'g')
    group.setAttribute('id', scopedId(state.instanceId, 'graph-edges'))
    group.setAttribute('class', 'graph-edges')
    parentEl.appendChild(group)
  }

  const updateData = () => {
    if (!group) return
    const data = resolve()
    const nextIds = new Set(data.map((d) => d.id))
    for (const [id, el] of pathById) {
      if (!nextIds.has(id)) {
        el.remove()
        pathById.delete(id)
        dataById.delete(id)
      }
    }
    for (const d of data) {
      let el = pathById.get(d.id)
      if (!el) {
        el = document.createElementNS(SVG, 'path')
        el.setAttribute('class', 'graph-edge')
        group.appendChild(el)
        pathById.set(d.id, el)
      }
      dataById.set(d.id, d)
    }
  }

  const forEachPath = (fn: (el: SVGPathElement, d: ResolvedGraphEdge) => void) => {
    for (const [id, el] of pathById) fn(el, dataById.get(id)!)
  }

  const updateTransform = () => {
    forEachPath((el, d) => {
      if (d) el.setAttribute('d', pathD(d))
    })
  }

  const updateStyle = () => {
    forEachPath((el, d) => {
      if (!d) return
      const paint = state.getEdgePaint(d.id)
      if (!paint || !paint.visible) {
        el.style.display = 'none'
        return
      }
      el.style.display = ''
      el.setAttribute('fill', 'none')
      el.setAttribute('stroke', paint.stroke)
      const target = d.target as { dampedDistScale?: number }
      const w = paint.width * (target.dampedDistScale || 1) * (d.selected || d.highlighted ? 1.25 : 1)
      el.setAttribute('stroke-width', String(w))
      el.setAttribute('stroke-opacity', String(paint.opacity))
      if (paint.dashArray) el.setAttribute('stroke-dasharray', paint.dashArray)
      else el.removeAttribute('stroke-dasharray')
      if (paint.arrowEnd) {
        el.setAttribute('marker-end', arrowMarkerUrl(state.instanceId, paint.arrowSize, paint.stroke))
      } else el.removeAttribute('marker-end')
      if (paint.arrowStart) {
        el.setAttribute('marker-start', arrowMarkerUrl(state.instanceId, paint.arrowSize, paint.stroke))
      } else el.removeAttribute('marker-start')
      el.classList.toggle('selected', d.selected)
      el.classList.toggle('highlighted', d.highlighted)
    })
  }

  return {
    name: 'graph-edges',
    view: null as unknown,
    args: { hidden: false, hideOnDrag: false, plane: 'content' as const },
    needs: ['data', 'transform', 'style'] as const,

    update: {
      parent: () => attach(),
      data: () => {
        updateData()
        updateTransform()
        updateStyle()
      },
      transformation: () => {
        updateTransform()
      },
      pathes: () => updateTransform(),
      style: () => {
        updateTransform()
        updateStyle()
      },
    },

    bindView(ctx: unknown) {
      view = ctx as NonNullable<typeof view>
      ;(this as { view: unknown }).view = ctx
    },
  }
}