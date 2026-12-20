import type { StyleResolver, StyleResolverEnv } from '../style/resolve.js'
import type { StyleManager } from '../style/manager.js'
import { diskRadiusFromCache } from '../style/metrics.js'
import { graphIdOfNode } from './focus-semantics.js'
import type { GraphNodeIndex } from './node-index.js'
import { NodeShapeOverlay } from './node-overlay.js'
import { nodesLayerSelector, scopedId } from '../instance/svg-ids.js'
import type { ResolvedEdgePaint, ResolvedNodePaint } from '../style/types.js'

export class StyleRenderer {
  private overlay = new NodeShapeOverlay()
  private nodePaintCache = new Map<string, ResolvedNodePaint>()
  private edgePaintCache = new Map<string, ResolvedEdgePaint>()
  private reducedMotion = false
  private mq: MediaQueryList | null = null
  private mqListener: (() => void) | null = null

  constructor(
    private container: HTMLElement,
    private instanceId: string,
    private styleManager: StyleManager,
    private resolver: StyleResolver,
  ) {
    this.bindReducedMotion()
  }

  private bindReducedMotion(): void {
    if (typeof window === 'undefined' || !window.matchMedia) return
    this.mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    const apply = () => {
      this.reducedMotion = this.mq?.matches ?? false
      this.container.classList.toggle('poincare-reduced-motion', this.reducedMotion)
    }
    apply()
    this.mqListener = apply
    this.mq.addEventListener('change', apply)
  }

  getNodePaintCache(): ReadonlyMap<string, ResolvedNodePaint> {
    return this.nodePaintCache
  }

  getEdgePaintCache(): ReadonlyMap<string, ResolvedEdgePaint> {
    return this.edgePaintCache
  }

  isReducedMotion(): boolean {
    return this.reducedMotion
  }

  animationDuration(): number {
    const base = this.styleManager.getResolved().animation.duration
    if (this.reducedMotion) return 0
    return base
  }

  applyCssVars(): void {
    const s = this.styleManager.getResolved()
    const el = this.container
    el.style.setProperty('--pnc-disk-bg', s.disk.background)
    el.style.setProperty('--pnc-disk-border', s.disk.borderColor)
    el.style.setProperty('--pnc-disk-border-width', `${s.disk.borderWidth}px`)
    el.style.setProperty('--pnc-label-color', s.labels.color)
    el.style.setProperty('--pnc-label-font', s.labels.fontFamily)
    el.style.setProperty('--pnc-label-size', `${s.labels.fontSize}px`)
    const trans = !this.reducedMotion && s.animation.enableTransitions
    el.style.setProperty('--pnc-transition-ms', trans ? `${s.animation.duration}ms` : '0ms')
  }

  resolveAll(env: StyleResolverEnv, ht: { data?: { each: (fn: (n: unknown) => void) => void } }, index: GraphNodeIndex, svg: SVGSVGElement): void {
    this.resolver.refreshCaches(env)
    this.nodePaintCache.clear()
    this.edgePaintCache.clear()
    this.overlay.ensure(svg, this.instanceId)
    ht.data?.each((n: unknown) => {
      const id = graphIdOfNode(n)
      if (!id) return
      const cache = (n as { cache?: { x?: number; y?: number; r?: number }; dampedDistScale?: number }).cache
      const scale = (n as { dampedDistScale?: number }).dampedDistScale ?? 1
      const diskRadius = diskRadiusFromCache(cache)
      const paint = this.resolver.resolveNode(env, id, {
        diskRadius,
        projectedScale: scale,
        hyperbolicDistance: this.resolver.hyperbolicFromNode(n),
      })
      this.nodePaintCache.set(id, paint)
    })
    for (const e of env.graphInput.edges) {
      if (!env.mountedIds.has(e.source) || !env.mountedIds.has(e.target)) continue
      this.edgePaintCache.set(e.id, this.resolver.resolveEdge(env, e, 1))
    }
    this.applyCssVars()
    this.paintDom(env, ht, index, svg)
  }

  paintDom(
    env: StyleResolverEnv,
    ht: { data?: { each: (fn: (n: unknown) => void) => void } },
    index: GraphNodeIndex,
    svg: SVGSVGElement,
  ): void {
    this.applyCssVars()
    const circles = [...svg.querySelectorAll(`${nodesLayerSelector(this.instanceId)} circle`)] as SVGCircleElement[]
    const circleById = new Map<string, SVGCircleElement>()
    for (const c of circles) {
      const id = graphIdOfNode((c as unknown as { __data__?: unknown }).__data__)
      if (id) circleById.set(id, c)
    }

    this.overlay.clear()
    ht.data?.each((n: unknown) => {
      const id = graphIdOfNode(n)
      if (!id) return
      const paint = this.nodePaintCache.get(id)
      const circle = circleById.get(id)
      if (!paint || !circle) return
      const isCircle = paint.shape === 'circle'
      circle.setAttribute('fill', isCircle ? paint.fill : 'transparent')
      circle.setAttribute('fill-opacity', isCircle ? String(paint.opacity) : '0')
      circle.setAttribute('stroke', isCircle ? paint.stroke : 'transparent')
      circle.setAttribute('stroke-width', isCircle ? String(paint.strokeWidth) : '0')
      circle.style.visibility = paint.visible ? 'visible' : 'hidden'

      const b = circle.getBoundingClientRect()
      const cx = b.x + b.width / 2
      const cy = b.y + b.height / 2
      const svgRect = svg.getBoundingClientRect()
      const scx = cx - svgRect.x
      const scy = cy - svgRect.y
      this.overlay.upsert({ graphId: id, paint, cx: scx, cy: scy })

      const label = this.resolver.resolveLabel(env, id, (n as { precalc?: { label?: string } }).precalc?.label || id, {
        diskRadius: diskRadiusFromCache((n as { cache?: { r?: number } }).cache),
        projectedScale: (n as { dampedDistScale?: number }).dampedDistScale ?? 1,
      })
      const labelEl = findLabelForNode(svg, (n as { precalc?: { label?: string } }).precalc?.label)
      if (labelEl) {
        labelEl.textContent = label.text
        labelEl.setAttribute('fill', label.color)
        labelEl.setAttribute('font-family', label.fontFamily)
        labelEl.setAttribute('font-size', `${label.fontSize}px`)
        labelEl.setAttribute('font-weight', String(label.fontWeight))
        labelEl.setAttribute('opacity', String(label.opacity))
        labelEl.style.visibility = label.visible ? 'visible' : 'hidden'
        labelEl.style.maxWidth = `${label.maxWidth}px`
      }
    })
    void index
    void ht
  }

  destroy(): void {
    this.mq?.removeEventListener('change', this.mqListener!)
    this.mq = null
    this.mqListener = null
    this.overlay.destroy()
    this.nodePaintCache.clear()
    this.edgePaintCache.clear()
  }
}

function findLabelForNode(svg: SVGSVGElement, labelText?: string): SVGTextElement | null {
  if (!labelText) return null
  for (const t of svg.querySelectorAll('text.caption')) {
    if (t.textContent === labelText) return t as SVGTextElement
  }
  return null
}

export function rewriteGraphEdgeGroupId(svg: SVGSVGElement, instanceId: string): void {
  const g = svg.querySelector('g.graph-edges, g#graph-edges')
  if (g) {
    g.setAttribute('id', scopedId(instanceId, 'graph-edges'))
    g.setAttribute('class', 'graph-edges')
  }
}