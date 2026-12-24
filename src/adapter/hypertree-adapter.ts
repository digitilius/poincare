import * as hyt from 'd3-hypertree'
import type { InternalGraph } from '../graph/model.js'
import type { PersistentSpanningProjection } from '../graph/spanning-tree.js'
import {
  buildPersistentSpanningTree,
  canonicalSpanningTreeRoot,
} from '../graph/spanning-tree.js'
import type { MountResult } from '../graph/mount.js'
import type { PoincareMountPolicy, PoincareScaleBounds, PoincareViewOptions } from '../types.js'
import { PoincareError } from '../errors.js'
import { createGraphEdgeLayer } from './graph-edge-layer.js'
import { createNodeShapeLayer } from './node-shape-layer.js'
import { ensureGraphEdgeMarkers } from './graph-edge-markers.js'
import {
  applyFocusSemantics,
  centerGraphId,
  directNeighborIds,
  graphIdOfNode,
  RENDERED_CENTER_THRESHOLD,
  renderedCenterDistance,
  settleRenderedLayout,
  waitHypertreeIdle,
  type NavMechanism,
} from './focus-semantics.js'
import { GraphNodeIndex } from './node-index.js'
import type { PoincareGraphInput } from '../types.js'
import { nodesLayerSelector, prefixSvgIds } from '../instance/svg-ids.js'
import { StyleResolver } from '../style/resolve.js'
import { SemanticZoomLodState } from '../style/semantic-zoom.js'
import type { StyleManager } from '../style/manager.js'
import type {
  EdgeRenderContext,
  EdgeVisualState,
  NodeRenderContext,
  NodeStyleContext,
  NodeVisualState,
} from '../style/types.js'
import { RendererErrorDeduper } from '../style/renderer-errors.js'
import type { RendererErrorHandler } from './renderer-host.js'
import { StyleRenderer, rewriteGraphEdgeGroupId } from './style-renderer.js'
import type { ResolvedGraphEdge } from './graph-edge-layer.js'

export interface NavStepResult {
  mechanism: NavMechanism
  ms: number
  gotoSettleMs?: number
  renderedCenterDistance: number | null
  rebuildReason?: string
}

export type NodeClickHandler = (graphId: string) => void
export type SelectionToggleHandler = (graphId: string) => void
export type StyleErrorHandler = (error: Error) => void
export type ScaleChangedHandler = (payload: { scale: number; min: number; max: number }) => void

const SCALE_PIN_EPS = 1e-6

export class HypertreeAdapter {
  readonly parent: HTMLElement
  readonly fullGraphInput: PoincareGraphInput
  readonly fullGraph: InternalGraph
  sessionTreeRoot: string
  readonly mountPolicy?: PoincareMountPolicy

  private _mountPack: MountResult
  private mountGraph: InternalGraph
  private persistent: PersistentSpanningProjection
  private loadedVertexSet = new Set<string>()
  private rebuildCount = 0
  private currentFocus: string
  private viewOptions: PoincareViewOptions
  private index = new GraphNodeIndex()
  private ht!: any
  private layer: ReturnType<typeof createGraphEdgeLayer>
  private nodeShapeLayer: ReturnType<typeof createNodeShapeLayer>
  private nodeClickHandler?: NodeClickHandler
  private selectionToggleHandler?: SelectionToggleHandler
  private suppressNextClick = false
  private deferGraphEdges = false
  private currentFocusNeighborSet = new Set<string>()
  private lastMechanism: NavMechanism | null = null
  initialMountMs: number | null = null
  readonly instanceId: string
  private readonly styleManager: StyleManager
  private readonly styleResolver = new StyleResolver()
  private readonly styleRenderer: StyleRenderer
  private selection = new Set<string>()
  private hoveredId: string | null = null
  private onStyleError?: StyleErrorHandler
  private pointerTargetId: string | null = null
  private pointerDownListener: ((ev: PointerEvent) => void) | null = null
  private pointerMoveListener: ((ev: PointerEvent) => void) | null = null
  private pointerUpListener: ((ev: PointerEvent) => void) | null = null
  private pointerLeaveListener: (() => void) | null = null
  private clickCaptureListener: ((ev: MouseEvent) => void) | null = null
  private readonly semanticZoomLod = new SemanticZoomLodState()
  private readonly publicNodeById = new Map<string, Readonly<PoincareGraphInput['nodes'][number]>>()
  private readonly publicEdgeById = new Map<string, Readonly<PoincareGraphInput['edges'][number]>>()
  private readonly nodeStyleContextById = new Map<string, NodeStyleContext>()
  private readonly rendererErrorDeduper = new RendererErrorDeduper()
  private lastLabelAreaMax: number | null = null
  private pinnedScale: number | null = null
  private suppressScalePinTracking = false
  private onScaleChanged?: ScaleChangedHandler
  private readonly handleRendererError: RendererErrorHandler = (phase, error, info) => {
    if (
      !this.rendererErrorDeduper.shouldEmit(
        this.styleManager.getEpoch(),
        info.rendererName,
        phase,
        info.elementId,
      )
    ) {
      return
    }
    this.onStyleError?.(error)
  }

  constructor(
    parent: HTMLElement,
    fullGraph: InternalGraph,
    fullGraphInput: PoincareGraphInput,
    sessionTreeRoot: string,
    focusId: string,
    viewOptions: PoincareViewOptions,
    mountPack: MountResult,
    mountPolicy: PoincareMountPolicy | undefined,
    instanceId: string,
    styleManager: StyleManager,
    onStyleError?: StyleErrorHandler,
  ) {
    this.instanceId = instanceId
    this.styleManager = styleManager
    this.onStyleError = onStyleError
    this.styleRenderer = new StyleRenderer(parent, instanceId, styleManager, this.styleResolver, () => {
      this.applyInteractionTuning()
    })
    this.parent = parent
    this.fullGraph = fullGraph
    this.fullGraphInput = fullGraphInput
    this.sessionTreeRoot = sessionTreeRoot
    this.mountPolicy = mountPolicy
    this._mountPack = mountPack
    this.mountGraph = mountPack.mountGraph
    this.currentFocus = focusId
    this.viewOptions = { ...viewOptions }
    this.persistent = buildPersistentSpanningTree(this.mountGraph, sessionTreeRoot)
    this.loadedVertexSet = new Set(this.persistent.vertexIds)
    for (const n of fullGraphInput.nodes) {
      const meta = n.metadata ? Object.freeze({ ...n.metadata }) : undefined
      this.publicNodeById.set(n.id, Object.freeze({ ...n, metadata: meta }))
    }
    for (const e of fullGraphInput.edges) {
      const meta = e.metadata ? Object.freeze({ ...e.metadata }) : undefined
      this.publicEdgeById.set(e.id, Object.freeze({ ...e, metadata: meta }))
    }

    const edgeState = {
      instanceId: this.instanceId,
      getGraphEdges: () => (this.deferGraphEdges ? [] : this.filterEdges()),
      resolveNode: (id: string) => this.index.get(id),
      selected: this.selection,
      highlighted: new Set<string>(),
      getEdgePaint: (edgeId: string) => this.styleRenderer.getEdgePaintCache().get(edgeId),
      getNodePaint: (graphId: string) => this.styleRenderer.getNodePaintCache().get(graphId),
      getEdgeRenderContext: (edge: ResolvedGraphEdge, pathD: string) => this.buildEdgeRenderContext(edge, pathD),
      getCustomEdgeRenderer: (name: string) => this.styleManager.renderers.getEdgeRenderer(name).renderer,
      onRendererError: this.handleRendererError,
    }
    this.layer = createGraphEdgeLayer(edgeState)
    this.nodeShapeLayer = createNodeShapeLayer({
      instanceId: this.instanceId,
      getPaint: (graphId) => this.styleRenderer.getNodePaintCache().get(graphId),
      getNodeRenderContext: (id, node, paint, radius) => this.buildNodeRenderContext(id, node, paint, radius),
      getCustomNodeRenderer: (name: string) => this.styleManager.renderers.getNodeRenderer(name).renderer,
      onRendererError: this.handleRendererError,
    })
    this.styleManager.setOnRendererRegistryChange((kind, name) => {
      if (kind === 'node') {
        ;(this.nodeShapeLayer as { releaseRendererName?: (n: string) => void }).releaseRendererName?.(name)
      } else {
        ;(this.layer as { releaseRendererName?: (n: string) => void }).releaseRendererName?.(name)
      }
    })
  }

  private visualNodeState(ctx: NodeStyleContext): NodeVisualState {
    if (ctx.isDisabled) return 'disabled'
    if (ctx.isFocused) return 'focused'
    if (ctx.isSelected) return 'selected'
    if (ctx.isHovered) return 'hovered'
    if (ctx.isFocusRelated) return 'focusRelated'
    if (ctx.isPeripheral) return 'peripheral'
    return 'default'
  }

  private buildNodeRenderContext(
    id: string,
    node: unknown,
    paint: import('../style/types.js').ResolvedNodeStyle,
    radius: number,
  ): NodeRenderContext | null {
    const ctx = this.nodeStyleContextById.get(id)
    const pub = this.publicNodeById.get(id) ?? Object.freeze({ id, label: id })
    if (!ctx || !paint) return null
    const scale = (node as { dampedDistScale?: number }).dampedDistScale ?? 1
    return Object.freeze({
      node: pub,
      style: paint,
      state: this.visualNodeState(ctx),
      lod: ctx.lod,
      radius,
      screenRadiusPx: paint.screenRadiusPx,
      projectedScale: scale,
    })
  }

  private buildEdgeRenderContext(edge: ResolvedGraphEdge, pathD: string): EdgeRenderContext | null {
    const input = this.publicEdgeById.get(edge.id)
    const paint = this.styleRenderer.getEdgePaintCache().get(edge.id)
    if (!input || !paint) return null
    const sc = edge.source as { cache?: { re?: number; im?: number } }
    const tc = edge.target as { cache?: { re?: number; im?: number } }
    const state: EdgeVisualState = edge.selected
      ? 'selected'
      : edge.highlighted
        ? 'hovered'
        : edge.source === this.currentFocus || edge.target === this.currentFocus
          ? 'focused'
          : 'default'
    return Object.freeze({
      edge: input,
      style: paint,
      state,
      pathD,
      source: { x: sc.cache?.re ?? 0, y: sc.cache?.im ?? 0 },
      target: { x: tc.cache?.re ?? 0, y: tc.cache?.im ?? 0 },
    })
  }

  private hypertreeDrawContext(): {
    data: { each: (fn: (n: unknown) => void) => void }
    model: { draw: { node: { r: (u: unknown, d: unknown) => number } } }
    unitdisk: unknown
  } | null {
    type DrawModel = { draw: { node: { r: (u: unknown, d: unknown) => number } } }
    const layerView = (this.layer as { view?: { model?: DrawModel } }).view
    const model = layerView?.model ?? (this.ht as { model?: DrawModel }).model
    if (!model?.draw?.node || !this.ht?.data) return null
    return { data: this.ht.data, model, unitdisk: this.ht.unitdisk }
  }

  applyInteractionTuning(): void {
    if (!this.ht) return
    const dur = this.styleRenderer.animationDuration()
    const anim = (this.ht as { args?: { interaction?: { animation?: { duration?: number } } } }).args?.interaction
      ?.animation
    if (anim) anim.duration = dur
    this.styleRenderer.applyCssVars()
  }

  getStyleEpoch(): number {
    return this.styleManager.getEpoch()
  }

  setSelection(ids: Iterable<string>): void {
    this.selection.clear()
    for (const id of ids) this.selection.add(id)
    this.scheduleStyleRefresh()
  }

  getSelection(): string[] {
    return [...this.selection].sort()
  }

  setSelectionToggleHandler(h: SelectionToggleHandler): void {
    this.selectionToggleHandler = h
  }

  applyStylesFromManager(): void {
    const svg = this.parent.querySelector('svg')
    if (!svg || !this.ht) return
    this.scanHover()
    const env = this.styleResolverEnv()
    this.styleResolver.refreshCaches(env)
    const drawCtx = this.hypertreeDrawContext()
    if (!drawCtx) return
    this.syncLabelQuotaFromStyle()
    this.refreshLabelLayerBackgrounds()
    this.styleRenderer.resolveAll(env, drawCtx, this.index, svg as SVGSVGElement)
    this.captureNodeStyleContexts(env, drawCtx, svg as SVGSVGElement)
    this.nodeShapeLayer.update.data()
    this.syncGraphEdges()
    this.applyInteractionTuning()
    const stroke = this.styleManager.getResolved().edges.stroke
    ensureGraphEdgeMarkers(svg as SVGSVGElement, this.instanceId, stroke)
  }

  scheduleStyleRefresh(): void {
    this.styleManager.refreshStyles()
  }

  private styleResolverEnv() {
    return {
      graph: this.mountGraph,
      graphInput: this.fullGraphInput,
      persistent: this.persistent,
      focusId: this.currentFocus,
      selection: this.selection,
      hoveredId: this.hoveredId,
      focusNeighborIds: this.currentFocusNeighborSet,
      mountedIds: this.loadedVertexSet,
      style: this.styleManager.getResolved(),
      nodeStyleFn: this.styleManager.getNodeStyleFn(),
      edgeStyleFn: this.styleManager.getEdgeStyleFn(),
      labelFormatter: this.styleManager.getLabelFormatter(),
      onStyleFnError: (error: Error) => this.onStyleError?.(error),
      semanticZoomLod: this.semanticZoomLod,
      rendererRegistry: this.styleManager.renderers,
      onUnknownRenderer: (kind: 'node' | 'edge', name: string) => {
        this.onStyleError?.(new Error(`Unknown ${kind} renderer: ${name}`))
      },
    }
  }

  private captureNodeStyleContexts(
    env: ReturnType<HypertreeAdapter['styleResolverEnv']>,
    ht: { data: { each: (fn: (n: unknown) => void) => void }; model: { draw: { node: { r: (u: unknown, d: unknown) => number } } }; unitdisk: unknown },
    svg: SVGSVGElement,
  ): void {
    this.nodeStyleContextById.clear()
    const rect = svg.getBoundingClientRect()
    const norm = Math.min(rect.width, rect.height) || 1
    ht.data.each((n: unknown) => {
      const id = graphIdOfNode(n)
      if (!id) return
      const cache = (n as { cache?: { r?: number; re?: number; im?: number } }).cache
      const scale = (n as { dampedDistScale?: number }).dampedDistScale ?? 1
      const modelRadius = ht.model.draw.node.r(ht.unitdisk, n)
      const re = cache?.re ?? 0
      const im = cache?.im ?? 0
      const screenDistance = Math.hypot(re, im) * norm
      const screenRadiusPx = Math.max(1, modelRadius * scale * norm)
      const ctx = this.styleResolver.nodeContext(env, id, {
        diskRadius: Math.hypot(re, im),
        projectedScale: scale,
        hyperbolicDistance: this.styleResolver.hyperbolicFromNode(n),
        modelRadius,
        screenDistance,
        screenRadiusPx,
      })
      this.nodeStyleContextById.set(id, ctx)
    })
  }

  private scanHover(): void {
    let underMouse: string | null = null
    this.ht?.data?.each((n: unknown) => {
      if ((n as { underMouse?: boolean }).underMouse) underMouse = graphIdOfNode(n)
    })
    // Hypertree sets underMouse during live interaction; keep pointer-picked hover otherwise.
    if (underMouse !== null) this.hoveredId = underMouse
  }

  private finalizeSvgIds(): void {
    const svg = this.parent.querySelector('svg')
    if (!svg) return
    prefixSvgIds(svg as SVGSVGElement, this.instanceId)
    rewriteGraphEdgeGroupId(svg as SVGSVGElement, this.instanceId)
    const stroke = this.styleManager.getResolved().edges.stroke
    ensureGraphEdgeMarkers(svg as SVGSVGElement, this.instanceId, stroke)
  }

  private pickGraphIdFromEvent(ev: PointerEvent): string | null {
    const target = ev.target as Element | null
    if (target) {
      const labeled = target.closest('text.caption[data-poincare-node-id]')
      if (labeled) {
        const id = labeled.getAttribute('data-poincare-node-id')
        if (id) return id
      }
      const hit = target.closest(
        `[id$="-nodes"] circle, #nodes circle, [id$="-nodes"] .mouse-circle, #nodes .mouse-circle`,
      )
      if (hit) {
        const id = graphIdOfNode((hit as unknown as { __data__?: unknown }).__data__)
        if (id) return id
      }
    }
    return this.pickGraphIdAtClientPoint(ev.clientX, ev.clientY)
  }

  private pickGraphIdAtClientPoint(clientX: number, clientY: number): string | null {
    const svg = this.parent.querySelector('svg')
    if (!svg) return null
    let best: { id: string; d: number } | null = null
    for (const c of svg.querySelectorAll(`${nodesLayerSelector(this.instanceId)} circle`)) {
      const id = graphIdOfNode((c as unknown as { __data__?: unknown }).__data__)
      if (!id) continue
      const r = c.getBoundingClientRect()
      if (r.width < 0.5) continue
      const cx = r.x + r.width / 2
      const cy = r.y + r.height / 2
      const rad = Math.max(r.width, r.height) / 2 + 2
      const d = Math.hypot(clientX - cx, clientY - cy)
      if (d <= rad && (!best || d < best.d)) best = { id, d }
    }
    return best?.id ?? null
  }

  private labelAreaMaxFromStyle(): number {
    const maxVisible = this.styleManager.getResolved().labels.maxVisible
    return typeof maxVisible === 'number' && maxVisible > 0 ? maxVisible : 8
  }

  private syncLabelQuotaFromStyle(): void {
    if (this.viewOptions.labels === 'default' || this.viewOptions.labels === 'off' || !this.ht) return
    const areaMax = this.labelAreaMaxFromStyle()
    if (this.lastLabelAreaMax === areaMax) return
    this.lastLabelAreaMax = areaMax

    type HtRuntime = {
      args?: { filter?: { labels?: { quotas?: { areas?: { max?: number[]; type?: string } } } } }
      configure?: (overlay: unknown) => unknown
      layerStack?: { layers?: Record<string, { update?: { data?: () => void; style?: () => void } }> }
      update?: { transformation?: () => void; data?: () => void }
    }
    const ht = this.ht as HtRuntime
    const overlay = {
      filter: {
        labels: {
          quotas: {
            areas: { max: [areaMax] },
          },
        },
      },
    }

    if (typeof ht.configure === 'function') {
      ht.configure(overlay)
    } else {
      const areas = ht.args?.filter?.labels?.quotas?.areas
      if (areas) areas.max = [areaMax]
    }

    const layers = ht.layerStack?.layers
    layers?.labels?.update?.data?.()
    layers?.labels?.update?.style?.()
    ht.update?.transformation?.()
    this.flushView()
  }

  private refreshLabelLayerBackgrounds(): void {
    type LabelLayer = { update?: { style?: () => void; data?: () => void } }
    const layers = (this.ht as { layerStack?: { layers?: Record<string, LabelLayer> } })?.layerStack?.layers
    const labels = layers?.labels
    // Hypertree's labels.style() can drop caption nodes when quotas re-evaluate; data() restores them.
    labels?.update?.style?.()
    labels?.update?.data?.()
  }

  setScaleChangeHandler(handler: ScaleChangedHandler | undefined): void {
    this.onScaleChanged = handler
  }

  clearPinnedScale(): void {
    this.pinnedScale = null
  }

  private emitScaleChanged(λ: number, min: number, max: number, trackPin = true): void {
    if (trackPin && !this.suppressScalePinTracking && this.ht) {
      if (Math.abs(λ - this.ht.initλ) <= SCALE_PIN_EPS) {
        this.pinnedScale = null
      } else {
        this.pinnedScale = λ
      }
    }
    this.onScaleChanged?.({ scale: λ, min, max })
  }

  getScale(): number {
    const ht = this.ht as { state?: { transformation?: { state?: { λ?: number } } } } | undefined
    const λ = ht?.state?.transformation?.state?.λ
    if (typeof λ !== 'number') throw new PoincareError('DESTROYED')
    return λ
  }

  getScaleBounds(): PoincareScaleBounds {
    if (!this.ht) throw new PoincareError('DESTROYED')
    const ht = this.ht as { zoomBounds: [number, number]; initλ: number }
    const [min, max] = ht.zoomBounds
    return { min, max, initial: ht.initλ }
  }

  assertFiniteScale(scale: number): number {
    if (!Number.isFinite(scale)) throw new PoincareError('INVALID_SCALE', 'Non-finite hyperbolic scale')
    return scale
  }

  applyScaleImmediate(scale: number, pin = true): void {
    if (!this.ht) throw new PoincareError('DESTROYED')
    const ht = this.ht as {
      stopAnimation?: () => void
      clampλ: (λ: number) => number
      state: { transformation: { onDragλ: (λ: number) => void; cache: { centerNode?: unknown } } }
      updateLayoutPath_: (n: unknown) => void
      update?: { transformation?: () => void }
    }
    ht.stopAnimation?.()
    const clamped = ht.clampλ(this.assertFiniteScale(scale))
    if (pin) this.pinnedScale = clamped
    const t = ht.state.transformation
    t.onDragλ(clamped)
    const center = t.cache.centerNode
    if (center) ht.updateLayoutPath_(center)
    ht.update?.transformation?.()
    this.syncGraphEdges()
    this.scheduleStyleRefresh()
  }

  async applyScaleAnimated(scale: number, pin = true): Promise<void> {
    if (!this.ht) throw new PoincareError('DESTROYED')
    const ht = this.ht as {
      stopAnimation?: () => void
      clampλ: (λ: number) => number
      api: { gotoλ: (λ: number) => Promise<unknown> }
    }
    const clamped = ht.clampλ(this.assertFiniteScale(scale))
    if (pin) this.pinnedScale = clamped
    ht.stopAnimation?.()
    await ht.api.gotoλ(clamped)
    this.syncGraphEdges()
    this.scheduleStyleRefresh()
  }

  private applyPinnedScaleIfNeeded(): void {
    if (this.pinnedScale == null || !this.ht) return
    const ht = this.ht as { clampλ: (λ: number) => number }
    const clamped = ht.clampλ(this.pinnedScale)
    this.applyScaleImmediate(clamped)
  }

  getFocusId(): string {
    return this.currentFocus
  }

  getVisualCenterId(): string | null {
    return centerGraphId(this.ht)
  }

  getRebuildCount(): number {
    return this.rebuildCount
  }

  getMountPack(): MountResult {
    return this._mountPack
  }

  getLastMechanism(): NavMechanism | null {
    return this.lastMechanism
  }

  getMountedNodeIds(): string[] {
    return [...this.mountGraph.nodes.map((n) => n.id)].sort()
  }

  getMountGraph(): InternalGraph {
    return this.mountGraph
  }

  getDroppedHubIds(): string[] {
    return this._mountPack.droppedHubIds
  }

  isNodeMounted(id: string): boolean {
    return this.loadedVertexSet.has(id)
  }

  async init(focusId: string): Promise<void> {
    this.recomputeFocusNeighborSet()
    const mountT0 = performance.now()
    this.deferGraphEdges = true
    this.ht = new hyt.Hypertree({ parent: this.parent }, this.makeModelPersistent() as never)
    await this.ht.initPromise
    this.ht.stopAnimation?.()
    this.deferGraphEdges = false
    this.initialMountMs = performance.now() - mountT0
    this.finalizeSvgIds()
    this.rebuildNodeIndex()
    this.pointerDownListener = (ev: PointerEvent) => {
      if (ev.shiftKey) {
        this.suppressNextClick = true
        ev.preventDefault()
        ev.stopPropagation()
      }
      this.pointerTargetId = this.pickGraphIdFromEvent(ev)
    }
    this.pointerMoveListener = (ev: PointerEvent) => {
      const id = this.pickGraphIdFromEvent(ev)
      const prev = this.hoveredId
      if (id) {
        this.pointerTargetId = id
        this.hoveredId = id
      } else {
        this.pointerTargetId = null
        this.hoveredId = null
      }
      if (prev !== this.hoveredId) this.scheduleStyleRefresh()
    }
    this.pointerUpListener = (ev: PointerEvent) => {
      if (ev.shiftKey) {
        this.suppressNextClick = true
        ev.preventDefault()
        ev.stopPropagation()
        if (this.pointerTargetId && this.selectionToggleHandler) {
          this.selectionToggleHandler(this.pointerTargetId)
        }
      }
      requestAnimationFrame(() => {
        this.scanHover()
        this.nodeShapeLayer.update.transformation()
        const svg = this.parent.querySelector('svg')
        if (svg) this.styleRenderer.paintDomTransforms(this.ht, svg as SVGSVGElement)
      })
    }
    this.pointerLeaveListener = () => {
      const hadHover = this.hoveredId !== null
      this.hoveredId = null
      this.pointerTargetId = null
      if (hadHover) this.scheduleStyleRefresh()
    }
    this.clickCaptureListener = (ev: MouseEvent) => {
      if (ev.shiftKey) {
        this.suppressNextClick = true
        ev.preventDefault()
        ev.stopPropagation()
      }
    }
    this.parent.addEventListener('pointerdown', this.pointerDownListener, true)
    this.parent.addEventListener('pointermove', this.pointerMoveListener)
    this.parent.addEventListener('pointerup', this.pointerUpListener, true)
    this.parent.addEventListener('click', this.clickCaptureListener, true)
    this.parent.addEventListener('pointerleave', this.pointerLeaveListener)
    this.applySemanticsAndSync(focusId)
    const startNode = this.index.get(focusId)
    if (startNode && focusId !== this.sessionTreeRoot) {
      this.ht.api.clearSelection()
      await this.ht.api.gotoNode(startNode as never)
      await waitHypertreeIdle(this.ht)
      this.flushView()
    }
    this.syncGraphEdges()
  }

  setNodeClickHandler(h: NodeClickHandler): void {
    this.nodeClickHandler = h
  }

  async remountFromMountPack(pack: MountResult, preserveFocus: string, treeRoot = pack.sessionRootId): Promise<void> {
    this._mountPack = pack
    this.mountGraph = pack.mountGraph
    this.sessionTreeRoot = treeRoot
    const allowed = new Set(this.mountGraph.nodes.map((n) => n.id))
    const focusStill = allowed.has(preserveFocus) ? preserveFocus : pack.sessionRootId
    if (!allowed.has(this.currentFocus)) this.currentFocus = pack.sessionRootId
    await this.reloadPersistentModel(treeRoot, true)
    if (focusStill !== this.currentFocus || centerGraphId(this.ht) !== focusStill) {
      await this.runGotoOnly(focusStill)
      this.applySemanticsAndSync(focusStill)
    }
    this.applyPinnedScaleIfNeeded()
  }

  async applyViewOptionChange(prev: PoincareViewOptions, next: PoincareViewOptions): Promise<void> {
    this.viewOptions = { ...next }
    const needRemount = next.labels !== prev.labels || next.nodes !== prev.nodes
    if (needRemount) {
      await this.swapModel()
      this.rebuildCount++
    } else {
      this.applySemanticsAndSync(this.currentFocus)
      this.syncGraphEdges()
    }
  }

  async goto(graphId: string): Promise<NavStepResult> {
    const step = await this.gotoPersistentC(graphId)
    this.lastMechanism = step.mechanism
    return step
  }

  private filterEdges() {
    const base = this.mountGraph.edges.filter(
      (e) => this.loadedVertexSet.has(e.source) && this.loadedVertexSet.has(e.target),
    )
    if (this.viewOptions.edges === 'none') return []
    if (this.viewOptions.edges === 'tree') return base.filter((e) => this.persistent.treeEdgeIds.has(e.id))
    if (this.viewOptions.edges === 'focus') {
      return base.filter((e) => e.source === this.currentFocus || e.target === this.currentFocus)
    }
    return base
  }

  private recomputeFocusNeighborSet() {
    this.currentFocusNeighborSet = new Set(directNeighborIds(this.fullGraph, this.currentFocus))
  }

  private isFocusOrDirectNeighbor(n: unknown): boolean {
    const id = graphIdOfNode(n)
    if (!id) return false
    if (id === this.currentFocus) return true
    return this.currentFocusNeighborSet.has(id)
  }

  private pinnedFocusNeighbors(candidates: unknown[]): unknown[] {
    const focus = this.currentFocus
    const parentId = this.persistent.parentMap.get(focus) || ''
    const treeChildren: string[] = []
    for (const [id, p] of this.persistent.parentMap) {
      if (p === focus) treeChildren.push(id)
    }
    treeChildren.sort()
    const ordered: string[] = []
    if (parentId) ordered.push(parentId)
    ordered.push(...treeChildren)
    const remaining = [...this.currentFocusNeighborSet].filter((id) => !ordered.includes(id))
    remaining.sort(
      (a, b) => this.remainingDirectedDegree(b) - this.remainingDirectedDegree(a),
    )
    ordered.push(...remaining)
    const byId = new Map<string, unknown>()
    for (const n of candidates) {
      const id = graphIdOfNode(n)
      if (id) byId.set(id, n)
    }
    const out: unknown[] = []
    for (const id of ordered) {
      const n = byId.get(id)
      if (n) out.push(n)
    }
    return out
  }

  private remainingDirectedDegree(id: string): number {
    let n = 0
    const focus = this.currentFocus
    for (const e of this.mountGraph.edges) {
      if (!e.directed) continue
      if (e.source === id || e.target === id) {
        const other = e.source === id ? e.target : e.source
        if (other !== focus) n++
      }
    }
    return n
  }

  private labelFilterConfig() {
    if (this.viewOptions.labels === 'default' || this.viewOptions.labels === 'off') return {}
    const maxVisible = this.styleManager.getResolved().labels.maxVisible
    const areaMax = typeof maxVisible === 'number' && maxVisible > 0 ? maxVisible : 8
    return {
      weights: { importance: (n: unknown) => (this.isFocusOrDirectNeighbor(n) ? 1 : 0.15) },
      labels: {
        filters: { importance: { on: true, weight: 2 } },
        spacing: { on: true, em: 1.6 },
        quotas: {
          root: { max: 1, show: 'evenIfNotVisible' },
          highlighted: { max: 1, show: 'ifVisible' },
          pinned: { max: 32, show: 'ifVisible', nodes: (nodes: unknown[]) => this.pinnedFocusNeighbors(nodes) },
          areas: { type: 'rings', bounds: [], max: [areaMax], unusedTo: null },
        },
      },
    }
  }

  private patchStack(s: unknown[]): unknown[] {
    const withEdges = s.slice()
    const linkIdx = withEdges.findIndex((x) => typeof x === 'object' && x && (x as { name?: string }).name === 'link-arcs')
    withEdges.splice(linkIdx >= 0 ? linkIdx + 1 : withEdges.length, 0, (ctx: unknown) => {
      this.layer.bindView(ctx)
      return this.layer
    })
    const labelsIdx = withEdges.findIndex((x) => typeof x === 'object' && x && (x as { name?: string }).name === 'labels')
    withEdges.splice(labelsIdx >= 0 ? labelsIdx : withEdges.length, 0, (ctx: unknown) => {
      this.nodeShapeLayer.bindView(ctx)
      return this.nodeShapeLayer
    })
    return withEdges.map((item) => {
      if (typeof item !== 'object' || !item) return item
      const name = (item as { name?: string }).name
      if (name === 'center-node') {
        return { ...item, options: { ...(item as { options?: object }).options, hidden: false, hideOnDrag: false } }
      }
      if (name === 'nodes' && this.viewOptions.nodes === 'all') {
        return { ...item, options: { ...(item as { options?: object }).options, show: 'all' } }
      }
      if (name === 'labels' && this.viewOptions.labels === 'off') {
        return { ...item, options: { ...(item as { options?: object }).options, hidden: true } }
      }
      if (name === 'labels') {
        return {
          ...item,
          options: {
            ...(item as { options?: Record<string, unknown> }).options,
            background: (n: unknown) => {
              const id = graphIdOfNode(n)
              if (!id || id !== this.currentFocus) return false
              const focused = this.styleManager.getResolved().labels.states.focused
              if (typeof focused.background === 'string' && focused.background) return focused.background
              return this.styleManager.getTheme() === 'dark' ? '#1e2430' : true
            },
          },
        }
      }
      return item
    })
  }

  private makeModelPersistent() {
    const stackBase = (hyt.defaultLayers().slice() as unknown[]).filter((s) => {
      if (!(typeof s === 'object' && s)) return true
      const name = (s as { name?: string }).name
      return name !== 'stem-arc' && name !== 'link-arcs'
    })
    const stackPersistent = stackBase.filter(
      (s) =>
        !(
          typeof s === 'object' &&
          s &&
          ((s as { name?: string }).name === 'labels-force' || (s as { name?: string }).name === 'cells')
        ),
    )
    const initBFS = (_ht: unknown, n: unknown) => {
      const node = n as { data: { data?: { label?: string }; name?: string }; precalc: { label: string; clickable: boolean } }
      const d = node.data || {}
      const meta = d.data || {}
      node.precalc.label = meta.label || d.name || ''
      node.precalc.clickable = true
    }
    const stackPersistentWithEdges = this.patchStack(stackPersistent)
    const anim = this.styleRenderer.animationDuration()
    return {
      view: { renderer: 'svg' as const, transition: false },
      navigation: { start: { type: 'fit' as const }, origin: 'center' as const },
      interaction: {
        animation: { duration: anim, far: 'geodesic' as const, speed: null },
        onZoomChange: (λ: number, zoom: { min: number; max: number }) => {
          this.emitScaleChanged(λ, zoom.min, zoom.max)
        },
        highlight: {
          node: this.viewOptions.labels === 'priority' ? ('center' as const) : ('mousehover' as const),
          update: 'live' as const,
          delay: 0,
        },
        click: {
          action: 'none',
          onClick: (node: unknown) => {
            if (this.suppressNextClick) {
              this.suppressNextClick = false
              return
            }
            const id = graphIdOfNode(node)
            if (!id || !this.nodeClickHandler) return
            void Promise.resolve().then(() => this.nodeClickHandler!(id))
          },
        },
      },
      data: { loader: hyt.fromData(this.persistent.d3Root), initBFS },
      lang: { initBFS: (_ht: unknown, n: unknown) => initBFS(_ht, n) },
      filter: this.labelFilterConfig(),
      layers: { stack: stackPersistentWithEdges },
    }
  }

  private flushView() {
    this.ht.update?.transformation?.()
    this.ht.unitdisk?.frame?.()
  }

  rebuildNodeIndex(): void {
    this.index.rebuild(this.ht, graphIdOfNode)
  }

  syncGraphEdges(): void {
    this.flushView()
    this.nodeShapeLayer.update.transformation()
    this.layer.update.transformation()
    this.layer.update.style()
    const svg = this.parent.querySelector('svg')
    if (svg) this.styleRenderer.paintDomTransforms(this.ht, svg as SVGSVGElement)
  }

  private applySemanticsAndSync(graphId: string) {
    this.currentFocus = graphId
    this.recomputeFocusNeighborSet()
    applyFocusSemantics(this.ht, this.fullGraph, graphId)
    this.ht.api.refreshNodeFlags()
    this.flushView()
    this.applyStylesFromManager()
    requestAnimationFrame(() => {
      this.syncGraphEdges()
      this.applyStylesFromManager()
    })
  }

  private async swapModel(): Promise<void> {
    this.suppressScalePinTracking = true
    try {
      this.deferGraphEdges = true
      this.ht.api.clearSelection()
      await this.ht.api.setModel(this.makeModelPersistent() as never)
      await this.ht.initPromise
      this.ht.stopAnimation?.()
      this.deferGraphEdges = false
      this.ht.update?.data?.()
      this.flushView()
      await waitHypertreeIdle(this.ht)
      this.rebuildNodeIndex()
      this.finalizeSvgIds()
      this.applySemanticsAndSync(this.currentFocus)
      this.syncGraphEdges()
      this.applyPinnedScaleIfNeeded()
    } finally {
      this.suppressScalePinTracking = false
    }
  }

  private async reloadPersistentModel(rootId: string, countRebuild: boolean): Promise<void> {
    this.persistent = buildPersistentSpanningTree(this.mountGraph, rootId)
    this.loadedVertexSet = new Set(this.persistent.vertexIds)
    await this.swapModel()
    if (countRebuild) this.rebuildCount++
  }


  private async runGotoOnly(graphId: string): Promise<boolean> {
    const n = this.index.get(graphId)
    if (!n) return false
    this.ht.api.clearSelection()
    await this.ht.api.gotoNode(n as never)
    await waitHypertreeIdle(this.ht)
    this.flushView()
    return true
  }

  private async measureCenter(targetId: string) {
    await settleRenderedLayout(this.parent, this.ht, this.index, targetId, 2)
    return renderedCenterDistance(this.ht, this.parent, this.index, targetId)
  }

  private stepResult(
    mechanism: NavMechanism,
    ms: number,
    targetId: string,
    extra?: { rebuildReason?: string; gotoSettleMs?: number },
  ): NavStepResult {
    return {
      mechanism,
      ms,
      renderedCenterDistance: renderedCenterDistance(this.ht, this.parent, this.index, targetId, this.instanceId),
      ...extra,
    }
  }

  private async finishCenteringCheck(graphId: string, t0: number, gotoSettleMs: number): Promise<NavStepResult> {
    let dist = await this.measureCenter(graphId)
    if (dist !== null && dist > RENDERED_CENTER_THRESHOLD) {
      const retryT0 = performance.now()
      this.ht.api.clearSelection()
      await this.runGotoOnly(graphId)
      this.applySemanticsAndSync(graphId)
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
      gotoSettleMs = performance.now() - retryT0
      dist = await this.measureCenter(graphId)
    }
    if (dist !== null && dist > RENDERED_CENTER_THRESHOLD) {
      await this.reloadPersistentModel(this.sessionTreeRoot, true)
      const recenterT0 = performance.now()
      await this.runGotoOnly(graphId)
      this.applySemanticsAndSync(graphId)
      await settleRenderedLayout(this.parent, this.ht, this.index, graphId, 2)
      gotoSettleMs = performance.now() - recenterT0
      return this.stepResult('c-rebuild', performance.now() - t0, graphId, {
        rebuildReason: 'centering-failure-after-retry',
        gotoSettleMs,
      })
    }
    return this.stepResult('c-goto', performance.now() - t0, graphId, { gotoSettleMs })
  }

  private async gotoPersistentC(graphId: string): Promise<NavStepResult> {
    if (!this.loadedVertexSet.has(graphId)) {
      return this.stepResult('c-fallback', 0, graphId)
    }
    const t0 = performance.now()
    const requiredRoot = canonicalSpanningTreeRoot(this.mountGraph, graphId, this.sessionTreeRoot)

    const isPersistentModelLoaded = (expectedRootId: string): boolean => {
      if (this.persistent.treeRootId !== expectedRootId) return false
      return this.index.size === this.persistent.vertexIds.length
    }

    if (!isPersistentModelLoaded(requiredRoot)) {
      const outside = this.persistent.treeRootId !== requiredRoot || !this.loadedVertexSet.has(graphId)
      await this.reloadPersistentModel(requiredRoot, outside)
      if (outside) {
        const gotoT0 = performance.now()
        if (!(await this.runGotoOnly(graphId))) {
          return this.stepResult('c-fallback', performance.now() - t0, graphId)
        }
        this.applySemanticsAndSync(graphId)
        await settleRenderedLayout(this.parent, this.ht, this.index, graphId, 2)
        return this.stepResult('c-rebuild', performance.now() - t0, graphId, {
          rebuildReason: 'target-outside-component',
          gotoSettleMs: performance.now() - gotoT0,
        })
      }
    }

    const gotoT0 = performance.now()
    if (graphId !== this.currentFocus) {
      if (!(await this.runGotoOnly(graphId))) {
        return this.stepResult('c-fallback', performance.now() - t0, graphId)
      }
      this.applySemanticsAndSync(graphId)
    } else {
      await this.runGotoOnly(graphId)
      this.applySemanticsAndSync(graphId)
    }
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
    const gotoSettleMs = performance.now() - gotoT0
    return this.finishCenteringCheck(graphId, t0, gotoSettleMs)
  }

  destroy(): void {
    if (this.pointerDownListener) this.parent.removeEventListener('pointerdown', this.pointerDownListener, true)
    if (this.pointerMoveListener) this.parent.removeEventListener('pointermove', this.pointerMoveListener)
    if (this.pointerUpListener) this.parent.removeEventListener('pointerup', this.pointerUpListener, true)
    if (this.clickCaptureListener) this.parent.removeEventListener('click', this.clickCaptureListener, true)
    if (this.pointerLeaveListener) this.parent.removeEventListener('pointerleave', this.pointerLeaveListener)
    this.pointerDownListener = null
    this.pointerMoveListener = null
    this.pointerUpListener = null
    this.clickCaptureListener = null
    this.pointerLeaveListener = null
    this.styleRenderer.destroy()
    ;(this.layer as { dispose?: () => void }).dispose?.()
    ;(this.nodeShapeLayer as { dispose?: () => void }).dispose?.()
    this.semanticZoomLod.reset()
    this.rendererErrorDeduper.reset()
    this.lastLabelAreaMax = null
    this.ht?.stopAnimation?.()
    this.parent.replaceChildren()
  }

  getNodeIndex(): GraphNodeIndex {
    return this.index
  }
}