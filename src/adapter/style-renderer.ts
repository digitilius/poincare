import type { StyleResolver, StyleResolverEnv } from '../style/resolve.js'
import type { StyleManager } from '../style/manager.js'
import { diskRadiusFromCache } from '../style/metrics.js'
import { graphIdOfNode } from './focus-semantics.js'
import type { GraphNodeIndex } from './node-index.js'
import { nodesLayerSelector, scopedId } from '../instance/svg-ids.js'
import type { ResolvedEdgePaint, ResolvedNodePaint } from '../style/types.js'

type HypertreeView = {
  model: { draw: { node: { r: (u: unknown, d: unknown) => number } } }
  unitdisk: unknown
}

export class StyleRenderer {
  private nodePaintCache = new Map<string, ResolvedNodePaint>()
  private edgePaintCache = new Map<string, ResolvedEdgePaint>()
  private defaultLabelById = new Map<string, string>()
  private reducedMotion = false
  private mq: MediaQueryList | null = null
  private mqListener: (() => void) | null = null
  private onMotionChange?: () => void

  constructor(
    private container: HTMLElement,
    private instanceId: string,
    private styleManager: StyleManager,
    private resolver: StyleResolver,
    onMotionChange?: () => void,
  ) {
    this.onMotionChange = onMotionChange
    this.bindReducedMotion()
  }

  private bindReducedMotion(): void {
    if (typeof window === 'undefined' || !window.matchMedia) return
    this.mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    const apply = () => {
      this.reducedMotion = this.mq?.matches ?? false
      this.container.classList.toggle('poincare-reduced-motion', this.reducedMotion)
      this.applyCssVars()
      this.onMotionChange?.()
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
    const focused = s.labels.states.focused
    const focusBg = focused.background ?? '#1e2430'
    const focusBorder = '#4dabf7'
    const focusColor = focused.color ?? '#f8f9fa'
    el.style.setProperty('--pnc-label-focus-bg', focusBg)
    el.style.setProperty('--pnc-label-focus-border', focusBorder)
    el.style.setProperty('--pnc-label-focus-color', focusColor)
    el.style.setProperty('--pnc-label-focus-pill-bg', focusBg)
    el.style.setProperty('--pnc-label-focus-pill-border', focusBorder)
    const trans = !this.reducedMotion && s.animation.enableTransitions
    el.style.setProperty('--pnc-transition-ms', trans ? `${s.animation.duration}ms` : '0ms')
    el.dataset.poincareTheme = this.styleManager.getTheme()
  }

  resolveAll(
    env: StyleResolverEnv,
    ht: { data: { each: (fn: (n: unknown) => void) => void }; model: HypertreeView['model']; unitdisk: unknown },
    index: GraphNodeIndex,
    svg: SVGSVGElement,
  ): void {
    if (!ht?.model?.draw?.node) return
    this.resolver.refreshCaches(env)
    this.nodePaintCache.clear()
    this.edgePaintCache.clear()
    const view: HypertreeView = { model: ht.model, unitdisk: ht.unitdisk }

    ht.data.each((n: unknown) => {
      const id = graphIdOfNode(n)
      if (!id) return
      const defaultLabel = (n as { precalc?: { label?: string } }).precalc?.label || id
      this.defaultLabelById.set(id, defaultLabel)
      const cache = (n as { cache?: { x?: number; y?: number; r?: number; re?: number; im?: number } }).cache
      const scale = (n as { dampedDistScale?: number }).dampedDistScale ?? 1
      const modelRadius = view.model.draw.node.r(view.unitdisk, n)
      const screen = this.screenMetrics(cache, scale, modelRadius, svg)
      const paint = this.resolver.resolveNode(env, id, {
        diskRadius: diskRadiusFromCache(cache),
        projectedScale: scale,
        hyperbolicDistance: this.resolver.hyperbolicFromNode(n),
        modelRadius,
        ...screen,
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

  /** Hypertree layer hooks: repaint labels / anchor circles without re-running style functions. */
  paintDomTransforms(
    ht: { data?: { each: (fn: (n: unknown) => void) => void } },
    svg: SVGSVGElement,
    env?: StyleResolverEnv,
  ): void {
    this.paintAnchorCircles(ht, svg)
    if (env) this.paintFocusCaptionBackgrounds(env, svg)
  }

  private screenMetrics(
    cache: { re?: number; im?: number; r?: number } | undefined,
    scale: number,
    modelRadius: number,
    svg: SVGSVGElement,
  ): { screenDistance: number; screenRadiusPx: number } {
    const rect = svg.getBoundingClientRect()
    const norm = Math.min(rect.width, rect.height) || 1
    const re = cache?.re ?? 0
    const im = cache?.im ?? 0
    const screenDistance = Math.hypot(re, im) * norm
    const screenRadiusPx = Math.max(1, modelRadius * scale * norm)
    return { screenDistance, screenRadiusPx }
  }

  private paintDom(
    env: StyleResolverEnv,
    ht: { data?: { each: (fn: (n: unknown) => void) => void } },
    index: GraphNodeIndex,
    svg: SVGSVGElement,
  ): void {
    this.paintAnchorCircles(ht, svg)
    this.paintLabels(env, ht as Parameters<StyleRenderer['paintLabels']>[1], svg)
    this.paintFocusCaptionBackgrounds(env, svg)
    void index
  }

  private paintAnchorCircles(
    ht: { data?: { each: (fn: (n: unknown) => void) => void } },
    svg: SVGSVGElement,
  ): void {
    const circles = [...svg.querySelectorAll(`${nodesLayerSelector(this.instanceId)} circle`)] as SVGCircleElement[]
    const circleById = new Map<string, SVGCircleElement>()
    for (const c of circles) {
      const id = graphIdOfNode((c as unknown as { __data__?: unknown }).__data__)
      if (id) circleById.set(id, c)
    }
    ht.data?.each((n: unknown) => {
      const id = graphIdOfNode(n)
      if (!id) return
      const paint = this.nodePaintCache.get(id)
      const circle = circleById.get(id)
      if (!paint || !circle) return
      const isCircle = paint.shape === 'circle' && paint.haloWidth <= 0
      circle.setAttribute('fill', isCircle ? paint.fill : 'transparent')
      circle.setAttribute('fill-opacity', isCircle ? String(paint.opacity) : '0')
      circle.setAttribute('stroke', isCircle ? paint.stroke : 'transparent')
      circle.setAttribute('stroke-width', isCircle ? String(paint.strokeWidth) : '0')
      circle.style.visibility = paint.visible ? 'visible' : 'hidden'
    })
  }

  private paintLabels(env: StyleResolverEnv, ht: { data?: { each: (fn: (n: unknown) => void) => void }; model: HypertreeView['model']; unitdisk: unknown }, svg: SVGSVGElement): void {
    const view: HypertreeView = { model: ht.model, unitdisk: ht.unitdisk }
    ht.data?.each((n: unknown) => {
      const id = graphIdOfNode(n)
      if (!id) return
      const defaultLabel = this.defaultLabelById.get(id) ?? (n as { precalc?: { label?: string } }).precalc?.label ?? id
      const cache = (n as { cache?: { r?: number; re?: number; im?: number } }).cache
      const scale = (n as { dampedDistScale?: number }).dampedDistScale ?? 1
      const modelRadius = view.model.draw.node.r(view.unitdisk, n)
      const screen = this.screenMetrics(cache, scale, modelRadius, svg)
      const label = this.resolver.resolveLabel(env, id, defaultLabel, {
        diskRadius: diskRadiusFromCache(cache),
        projectedScale: scale,
        hyperbolicDistance: this.resolver.hyperbolicFromNode(n),
        ...screen,
      })
      let labelEl = svg.querySelector(`text.caption[data-poincare-node-id="${CSS.escape(id)}"]`) as SVGTextElement | null
      if (!labelEl) {
        labelEl = findLabelForNode(svg, id, defaultLabel)
        if (labelEl) labelEl.setAttribute('data-poincare-node-id', id)
      }
      if (!labelEl) return
      const isFocus = id === env.focusId
      if (isFocus) labelEl.setAttribute('data-poincare-focus', '1')
      else labelEl.removeAttribute('data-poincare-focus')
      labelEl.textContent = label.text
      labelEl.setAttribute('fill', isFocus && this.styleManager.getTheme() === 'dark' ? env.style.labels.states.focused.color ?? label.color : label.color)
      labelEl.setAttribute('font-family', label.fontFamily)
      labelEl.setAttribute('font-size', `${label.fontSize}px`)
      labelEl.setAttribute('font-weight', String(label.fontWeight))
      labelEl.setAttribute('opacity', String(label.opacity))
      labelEl.style.visibility = label.visible ? 'visible' : 'hidden'
      labelEl.style.maxWidth = `${label.maxWidth}px`
      const dark = this.styleManager.getTheme() === 'dark'
      if (label.background) {
        labelEl.classList.add('pnc-label-pill')
        labelEl.style.paintOrder = 'stroke fill'
        labelEl.setAttribute('stroke', label.background)
        labelEl.setAttribute('stroke-width', dark ? '3' : '4')
        labelEl.setAttribute('stroke-linejoin', 'round')
      } else {
        labelEl.classList.remove('pnc-label-pill')
        labelEl.removeAttribute('stroke')
        labelEl.removeAttribute('stroke-width')
        labelEl.removeAttribute('stroke-linejoin')
      }
    })
  }

  private paintFocusCaptionBackgrounds(env: StyleResolverEnv, svg: SVGSVGElement): void {
    const dark = this.styleManager.getTheme() === 'dark'
    if (!dark) return
    const bg = env.style.labels.states.focused.background ?? '#1e2430'
    const border = '#4dabf7'
    for (const rect of svg.querySelectorAll('rect.caption-background, rect.caption-hover')) {
      const id = graphIdOfNode((rect as unknown as { __data__?: unknown }).__data__)
      if (id !== env.focusId) continue
      this.applyFocusPillRectStyle(rect as SVGRectElement, bg, border)
    }
  }

  private applyFocusPillRectStyle(rect: SVGRectElement, bg: string, border: string): void {
    rect.setAttribute('fill', bg)
    rect.style.fill = bg
    rect.setAttribute('stroke', border)
    rect.setAttribute('stroke-width', '1')
    rect.style.stroke = border
    rect.style.vectorEffect = 'non-scaling-stroke'
  }

  destroy(): void {
    this.mq?.removeEventListener('change', this.mqListener!)
    this.mq = null
    this.mqListener = null
    this.onMotionChange = undefined
    this.nodePaintCache.clear()
    this.edgePaintCache.clear()
    this.defaultLabelById.clear()
  }
}

function findLabelForNode(svg: SVGSVGElement, graphId: string, fallbackLabel: string): SVGTextElement | null {
  const byId = svg.querySelector(`text.caption[data-poincare-node-id="${CSS.escape(graphId)}"]`)
  if (byId) return byId as SVGTextElement
  for (const t of svg.querySelectorAll('text.caption')) {
    const el = t as SVGTextElement
    if (el.textContent === fallbackLabel) return el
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