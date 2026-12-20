import type { PoincareEdge } from '../types.js'
import { scopedId } from '../instance/svg-ids.js'
import { arrowMarkerUrl } from './graph-edge-markers.js'
import type { ResolvedEdgePaint } from '../style/types.js'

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
}

const SVG = 'http://www.w3.org/2000/svg'

/** Non-tree graph edges in SVG (Poincaré geodesics between node caches). */
export function createGraphEdgeLayer(state: GraphEdgeLayerState) {
  let view: {
    parent: { node?: () => Element } | Element
    projection: { geodesic: (a: unknown, b: unknown, c: number) => string }
    model: { draw: { link: { curvature?: number } } }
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
        selected: state.selected.has(e.id),
        highlighted: state.highlighted.has(e.id),
      })
    }
    return out
  }

  const pathD = (edge: ResolvedGraphEdge): string => {
    const s = edge.source as { cache: unknown }
    const t = edge.target as { cache: unknown }
    return view.projection.geodesic(s.cache, t.cache, view.model.draw.link.curvature ?? 1)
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
        el.setAttribute('marker-end', arrowMarkerUrl(state.instanceId, paint.arrowSize))
      } else el.removeAttribute('marker-end')
      if (paint.arrowStart) {
        el.setAttribute('marker-start', arrowMarkerUrl(state.instanceId, paint.arrowSize))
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
        updateStyle()
      },
      transformation: () => {
        updateTransform()
        updateStyle()
      },
      style: () => updateStyle(),
    },

    bindView(ctx: unknown) {
      view = ctx as NonNullable<typeof view>
      ;(this as { view: unknown }).view = ctx
    },
  }
}