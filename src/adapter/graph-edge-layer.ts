import type { PoincareEdge } from '../types.js'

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
  getGraphEdges: () => PoincareEdge[]
  resolveNode: (vertexId: string) => unknown | null
  selected: Set<string>
  highlighted: Set<string>
  strokeForRelation: (relation: string, edge: ResolvedGraphEdge) => string
  strokeWidth?: (edge: ResolvedGraphEdge) => number
}

const RELATION_COLORS: Record<string, string> = {
  link: '#4a90d9',
  depends: '#7b68a6',
  calls: '#2a9d8f',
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
    group.setAttribute('id', 'graph-edges')
    group.setAttribute('class', 'graph-edges')
    parentEl.appendChild(group)
  }

  const updateData = () => {
    if (!group) return
    const data = resolve()
    const nextIds = new Set(data.map(d => d.id))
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
      el.setAttribute('fill', 'none')
      el.setAttribute(
        'stroke',
        state.strokeForRelation(d.relation, d) || RELATION_COLORS[d.relation] || '#888',
      )
      const target = d.target as { dampedDistScale?: number }
      const w =
        (state.strokeWidth ? state.strokeWidth(d) : 0.004) *
        (target.dampedDistScale || 1) *
        (d.selected || d.highlighted ? 1.6 : 1)
      el.setAttribute('stroke-width', String(w))
      el.setAttribute('stroke-opacity', d.selected || d.highlighted ? '1' : '0.55')
      el.setAttribute('stroke-dasharray', d.directed ? '' : '0.02 0.01')
      if (d.directed) el.setAttribute('marker-end', 'url(#graph-edge-arrow)')
      else el.removeAttribute('marker-end')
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