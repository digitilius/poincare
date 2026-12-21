import type { PoincareEdge } from '../types.js'
import { scopedId } from '../instance/svg-ids.js'
import { arrowMarkerUrl } from './graph-edge-markers.js'
import type {
  EdgeRenderer,
  EdgeRenderContext,
  ResolvedEdgeStyle,
  ResolvedNodeStyle,
} from '../style/types.js'
import { boundaryRadiusView } from './node-shape-layer.js'
import { RendererHostManager, type RendererErrorHandler } from './renderer-host.js'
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
  getEdgePaint: (edgeId: string) => ResolvedEdgeStyle | undefined
  getNodePaint: (graphId: string) => ResolvedNodeStyle | undefined
  getEdgeRenderContext?: (edge: ResolvedGraphEdge, path: string) => EdgeRenderContext | null
  getCustomEdgeRenderer?: (name: string) => EdgeRenderer | null
  onRendererError?: RendererErrorHandler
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
  const gById = new Map<string, SVGGElement>()
  const pathById = new Map<string, SVGPathElement>()
  const dataById = new Map<string, ResolvedGraphEdge>()
  const rendererHosts = new RendererHostManager<EdgeRenderContext>()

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

  const paintFor = (node: unknown): ResolvedNodeStyle | undefined => {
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
    for (const [id, g] of gById) {
      if (!nextIds.has(id)) {
        rendererHosts.release(id, state.onRendererError)
        g.remove()
        gById.delete(id)
        pathById.delete(id)
        dataById.delete(id)
      }
    }
    for (const d of data) {
      let g = gById.get(d.id)
      if (!g) {
        g = document.createElementNS(SVG, 'g')
        g.setAttribute('class', 'poincare-edge-g')
        g.setAttribute('data-edge-id', d.id)
        g.setAttribute('pointer-events', 'none')
        const path = document.createElementNS(SVG, 'path')
        path.setAttribute('class', 'graph-edge')
        const custom = document.createElementNS(SVG, 'g')
        custom.setAttribute('class', 'poincare-edge-custom')
        custom.setAttribute('pointer-events', 'none')
        g.appendChild(path)
        g.appendChild(custom)
        group.appendChild(g)
        gById.set(d.id, g)
        pathById.set(d.id, path)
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
      const wrap = gById.get(d.id)
      if (!paint || !paint.visible) {
        if (wrap) wrap.style.display = 'none'
        return
      }
      if (wrap) wrap.style.display = ''
      const dPath = pathD(d)
      const useCustom = paint.renderer !== 'default'
      el.style.display = useCustom ? 'none' : ''
      if (!useCustom) {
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
      }
      const customHost = wrap?.querySelector('.poincare-edge-custom') as SVGGElement | null
      if (customHost) {
        customHost.style.display = useCustom ? '' : 'none'
        const renderer = useCustom ? state.getCustomEdgeRenderer?.(paint.renderer) ?? null : null
        const ctx = state.getEdgeRenderContext?.(d, dPath)
        if (useCustom && renderer && ctx) {
          rendererHosts.sync(d.id, paint.renderer, customHost, renderer, ctx, state.onRendererError)
        } else {
          rendererHosts.release(d.id, state.onRendererError)
        }
      }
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
    dispose() {
      rendererHosts.clear(state.onRendererError)
    },
    releaseRendererName(name: string) {
      rendererHosts.releaseByRendererName(name, state.onRendererError)
    },
  }
}