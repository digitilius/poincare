import type { InternalGraph } from '../graph/model.js'
import type { PersistentSpanningProjection } from '../graph/spanning-tree.js'
import type { PoincareEdge, PoincareNode } from '../types.js'
import { clamp } from './merge.js'
import {
  buildAllNodeDegrees,
  buildGraphDistanceMap,
  diskRadiusFromCache,
  hyperbolicDistanceFromRadius,
  treeDepthOf,
} from './metrics.js'
import { sanitizeColor } from './colors.js'
import { sanitizeIconGlyph, sanitizeImageUrl } from './image-url.js'
import { SemanticZoomLodState } from './semantic-zoom.js'
import type { RendererRegistry } from './renderer-registry.js'
import { truncateLabelText } from './label-truncate.js'
import { sanitizeFontFamily } from './sanitize.js'
import type {
  DeepPartial,
  EdgeStyleContext,
  EdgeStyleFn,
  LabelFormatter,
  NodeShape,
  NodeStyleContext,
  NodeStyleFn,
  PoincareStyleConfig,
  ResolvedEdgeStyle,
  ResolvedLabelPaint,
  ResolvedNodeStyle,
  SemanticZoomLevelOverride,
} from './types.js'

type InteractiveState = 'default' | 'focused' | 'selected' | 'hovered' | 'focusRelated' | 'peripheral' | 'disabled'

function pickState<T extends object>(
  states: Record<InteractiveState, T>,
  flags: {
    disabled: boolean
    focused: boolean
    selected: boolean
    hovered: boolean
    focusRelated: boolean
    peripheral: boolean
  },
): T {
  if (flags.disabled) return states.disabled
  if (flags.focused) return { ...states.default, ...states.focused }
  if (flags.selected) return { ...states.default, ...states.selected }
  if (flags.hovered) return { ...states.default, ...states.hovered }
  if (flags.focusRelated) return { ...states.default, ...states.focusRelated }
  if (flags.peripheral) return { ...states.default, ...states.peripheral }
  return states.default
}

function applyPatch<T extends object>(base: T, patch?: DeepPartial<T>): T {
  if (!patch) return base
  const out = { ...base }
  for (const [k, v] of Object.entries(patch)) {
    if (v === undefined) continue
    ;(out as Record<string, unknown>)[k] = v
  }
  return out
}

export interface StyleResolverEnv {
  graph: InternalGraph
  graphInput: { nodes: PoincareNode[]; edges: PoincareEdge[] }
  persistent: PersistentSpanningProjection
  focusId: string
  selection: Set<string>
  hoveredId: string | null
  focusNeighborIds: Set<string>
  mountedIds: Set<string>
  style: PoincareStyleConfig
  nodeStyleFn: NodeStyleFn | null
  edgeStyleFn: EdgeStyleFn | null
  labelFormatter: LabelFormatter | null
  onStyleFnError?: (error: Error) => void
  semanticZoomLod: SemanticZoomLodState
  rendererRegistry: RendererRegistry
  onUnknownRenderer?: (kind: 'node' | 'edge', name: string) => void
}

function freezeNode(node: PoincareNode): PoincareNode {
  const meta = node.metadata ? Object.freeze({ ...node.metadata }) : undefined
  return Object.freeze({ ...node, metadata: meta })
}

function freezeEdge(edge: PoincareEdge): PoincareEdge {
  const meta = edge.metadata ? Object.freeze({ ...edge.metadata }) : undefined
  return Object.freeze({ ...edge, metadata: meta })
}

export class StyleResolver {
  private graphDistances: Map<string, number> = new Map()
  private nodeById: Map<string, PoincareNode> = new Map()
  private degreeMap = new Map<string, { degree: number; inDegree: number; outDegree: number }>()
  private styleFnErrors = new Set<string>()

  refreshCaches(env: StyleResolverEnv): void {
    this.graphDistances = buildGraphDistanceMap(env.graph, env.focusId)
    this.nodeById = new Map(env.graphInput.nodes.map((n) => [n.id, freezeNode(n)]))
    this.degreeMap = buildAllNodeDegrees(env.graph)
    this.styleFnErrors.clear()
  }

  private reportStyleError(env: StyleResolverEnv, key: string, error: Error): void {
    if (this.styleFnErrors.has(key)) return
    this.styleFnErrors.add(key)
    env.onStyleFnError?.(error)
  }

  nodeContext(
    env: StyleResolverEnv,
    id: string,
    screen: Partial<
      Pick<NodeStyleContext, 'hyperbolicDistance' | 'screenDistance' | 'diskRadius' | 'projectedScale' | 'screenRadiusPx'> & {
        modelRadius?: number
      }
    >,
  ): NodeStyleContext {
    const deg = this.degreeMap.get(id) ?? { degree: 0, inDegree: 0, outDegree: 0 }
    const { degree, inDegree, outDegree } = deg
    const gd = this.graphDistances.get(id)
    const graphDistance = gd === undefined ? Infinity : gd
    const isFocused = id === env.focusId
    const isSelected = env.selection.has(id)
    const isHovered = env.hoveredId === id
    const isFocusRelated = isFocused || env.focusNeighborIds.has(id)
    const isPeripheral = !isFocusRelated && graphDistance > 1 && graphDistance !== Infinity
    const isDisabled = !env.mountedIds.has(id)
    const lodScratch: NodeStyleContext = {
      isFocused,
      isSelected,
      isHovered,
      isFocusRelated,
      isPeripheral,
      isDisabled,
      graphDistance,
      treeDepth: treeDepthOf(env.persistent, id),
      hyperbolicDistance: screen.hyperbolicDistance ?? 0,
      screenDistance: screen.screenDistance ?? 0,
      diskRadius: screen.diskRadius ?? 0,
      projectedScale: screen.projectedScale ?? 1,
      screenRadiusPx: screen.screenRadiusPx ?? 0,
      degree,
      inDegree,
      outDegree,
      lod: 'detailed',
    }
    const lod = env.semanticZoomLod.classify(id, env.style.semanticZoom, lodScratch)
    return {
      isFocused,
      isSelected,
      isHovered,
      isFocusRelated,
      isPeripheral,
      isDisabled,
      graphDistance,
      treeDepth: treeDepthOf(env.persistent, id),
      hyperbolicDistance: screen.hyperbolicDistance ?? 0,
      screenDistance: screen.screenDistance ?? 0,
      diskRadius: screen.diskRadius ?? 0,
      projectedScale: screen.projectedScale ?? 1,
      screenRadiusPx: screen.screenRadiusPx ?? 0,
      degree,
      inDegree,
      outDegree,
      lod,
    }
  }

  private applySemanticZoomNodePatch<T extends object>(base: T, patch?: SemanticZoomLevelOverride['nodes']): T {
    if (!patch) return base
    const { imageVisible, iconVisible, renderer, ...rest } = patch
    let out = applyPatch(base, rest as DeepPartial<T>)
    const rec = out as Record<string, unknown>
    if (imageVisible === false) rec.image = null
    if (iconVisible === false) rec.icon = null
    if (renderer) rec.renderer = renderer
    return out
  }

  private applySemanticZoomForNode(env: StyleResolverEnv, base: Record<string, unknown>, ctx: NodeStyleContext) {
    const sz = env.style.semanticZoom
    if (!sz.enabled) return base
    const level = sz.levels?.[ctx.lod]
    let out = this.applySemanticZoomNodePatch(base, level?.nodes)
    if (ctx.isFocused && sz.levels?.focus?.nodes) {
      out = this.applySemanticZoomNodePatch(out, sz.levels.focus.nodes)
    }
    return out
  }

  resolveNode(
    env: StyleResolverEnv,
    id: string,
    screen: Partial<NodeStyleContext> & { modelRadius?: number },
  ): ResolvedNodeStyle {
    const cfg = env.style.nodes
    const ctx = this.nodeContext(env, id, screen)
    const flags = {
      disabled: ctx.isDisabled,
      focused: ctx.isFocused,
      selected: ctx.isSelected,
      hovered: ctx.isHovered,
      focusRelated: ctx.isFocusRelated && !ctx.isFocused,
      peripheral: ctx.isPeripheral,
    }
    let base = { ...cfg, ...pickState(cfg.states, flags) }

    const pub = this.nodeById.get(id) || freezeNode({ id, label: id })
    for (const rule of env.style.rules.nodes) {
      const t = rule.match.type
      if (t && (pub.metadata?.type as string | undefined) !== t) continue
      const mk = rule.match.metadataKey
      if (mk && pub.metadata?.[mk] !== rule.match.metadataValue) continue
      base = applyPatch(base, rule.style as DeepPartial<typeof base>)
    }

    if (env.nodeStyleFn) {
      try {
        const patch = env.nodeStyleFn(pub, ctx)
        base = applyPatch(base, patch as DeepPartial<typeof base>)
      } catch (e) {
        this.reportStyleError(env, `node:${id}`, e instanceof Error ? e : new Error(String(e)))
      }
    }

    const statePatch = pickState(cfg.states, flags)
    base = applyPatch(base, statePatch as DeepPartial<typeof base>)
    base = this.applySemanticZoomForNode(env, base as Record<string, unknown>, ctx) as typeof base

    const scale = screen.projectedScale ?? 1
    let screenRadiusPx = screen.screenRadiusPx ?? (base.radius / Math.max(scale, 0.001)) * (base.size || 1) * 1000
    screenRadiusPx = clamp(screenRadiusPx, cfg.minScreenRadiusPx, cfg.maxScreenRadiusPx)

    const fill = sanitizeColor(base.fill, cfg.fill)
    const stroke = sanitizeColor(base.stroke, cfg.stroke)
    const haloColor = sanitizeColor(base.haloColor, cfg.haloColor)

    let image: string | null = null
    try {
      image = sanitizeImageUrl((base as { image?: unknown }).image, false)
    } catch {
      image = null
    }
    const icon = sanitizeIconGlyph((base as { icon?: unknown }).icon, false)
    let renderer = typeof (base as { renderer?: unknown }).renderer === 'string' ? (base as { renderer: string }).renderer : cfg.renderer
    if (!renderer?.trim()) renderer = 'default'
    const lookup = env.rendererRegistry.getNodeRenderer(renderer)
    if (lookup.unknown && env.rendererRegistry.shouldWarnUnknown(`node:${lookup.unknown}`)) {
      env.onUnknownRenderer?.('node', lookup.unknown)
    }
    renderer = lookup.name

    return {
      shape: base.shape as NodeShape,
      fill,
      stroke,
      strokeWidth: Number(base.strokeWidth),
      opacity: Number(base.opacity),
      haloColor,
      haloWidth: Number(base.haloWidth),
      visible: base.visible !== false,
      image,
      icon,
      renderer,
      screenRadiusPx,
      modelRadius: screen.modelRadius ?? base.radius,
      sizeFactor: Number(base.size) || 1,
    }
  }

  edgeContext(env: StyleResolverEnv, edge: PoincareEdge): EdgeStyleContext {
    const focus = env.focusId
    const isIncomingToFocus = edge.directed && edge.target === focus
    const isOutgoingFromFocus = edge.directed && edge.source === focus
    const isMutualWithFocus =
      edge.directed &&
      ((edge.source === focus && env.focusNeighborIds.has(edge.target)) ||
        (edge.target === focus && env.focusNeighborIds.has(edge.source)))
    const isTreeEdge = env.persistent.treeEdgeIds.has(edge.id)
    const sd = this.graphDistances.get(edge.source) ?? Infinity
    const td = this.graphDistances.get(edge.target) ?? Infinity
    const isFocusRelated = edge.source === focus || edge.target === focus
    const isSelectedRelated = env.selection.has(edge.source) || env.selection.has(edge.target)
    return {
      isTreeEdge,
      isIncomingToFocus,
      isOutgoingFromFocus,
      isMutualWithFocus,
      isFocusRelated,
      isSelectedRelated,
      isHovered: env.hoveredId === edge.source || env.hoveredId === edge.target,
      sourceDistance: sd,
      targetDistance: td,
      relation: edge.relation,
      directed: edge.directed,
    }
  }

  resolveEdge(env: StyleResolverEnv, edge: PoincareEdge, scale = 1): ResolvedEdgeStyle {
    const cfg = env.style.edges
    const ctx = this.edgeContext(env, edge)
    const flags = {
      disabled: false,
      focused: ctx.isFocusRelated,
      selected: ctx.isSelectedRelated,
      hovered: ctx.isHovered,
      focusRelated: ctx.isFocusRelated,
      peripheral: !ctx.isFocusRelated,
    }
    let base = { ...cfg, ...pickState(cfg.states, flags) }
    if (ctx.isTreeEdge) base = applyPatch(base, cfg.tree as DeepPartial<typeof base>)
    else base = applyPatch(base, cfg.nonTree as DeepPartial<typeof base>)
    if (ctx.isIncomingToFocus) base = applyPatch(base, cfg.incoming as DeepPartial<typeof base>)
    if (ctx.isOutgoingFromFocus) base = applyPatch(base, cfg.outgoing as DeepPartial<typeof base>)
    if (ctx.isMutualWithFocus) base = applyPatch(base, cfg.mutual as DeepPartial<typeof base>)

    for (const rule of env.style.rules.edges) {
      if (rule.match.relation && rule.match.relation !== edge.relation) continue
      base = applyPatch(base, rule.style as DeepPartial<typeof base>)
    }

    if (env.edgeStyleFn) {
      try {
        const patch = env.edgeStyleFn(freezeEdge(edge), ctx)
        base = applyPatch(base, patch as DeepPartial<typeof base>)
      } catch (e) {
        this.reportStyleError(env, `edge:${edge.id}`, e instanceof Error ? e : new Error(String(e)))
      }
    }

    base = applyPatch(base, pickState(cfg.states, flags) as DeepPartial<typeof base>)

    const sz = env.style.semanticZoom
    if (sz.enabled) {
      const edgeLod: NodeStyleContext['lod'] = ctx.isFocusRelated
        ? this.nodeContext(env, env.focusId, {}).lod
        : 'peripheral'
      const level = sz.levels?.[edgeLod]
      if (level?.edges) base = applyPatch(base, level.edges as DeepPartial<typeof base>)
      if (ctx.isFocusRelated && sz.levels?.focus?.edges) {
        base = applyPatch(base, sz.levels.focus.edges as DeepPartial<typeof base>)
      }
    }

    let widthPx = (Number(base.width) / Math.max(scale, 0.001)) * 1000
    widthPx = clamp(widthPx, cfg.minScreenWidthPx, cfg.maxScreenWidthPx)
    const width = widthPx / 1000

    let renderer = typeof base.renderer === 'string' ? base.renderer : cfg.renderer
    if (!renderer?.trim()) renderer = 'default'
    const lookup = env.rendererRegistry.getEdgeRenderer(renderer)
    if (lookup.unknown && env.rendererRegistry.shouldWarnUnknown(`edge:${lookup.unknown}`)) {
      env.onUnknownRenderer?.('edge', lookup.unknown)
    }
    renderer = lookup.name

    return {
      stroke: sanitizeColor(base.stroke, cfg.stroke),
      width,
      opacity: Number(base.opacity),
      dashArray: String(base.dashArray || ''),
      arrowStart: !!base.arrowStart,
      arrowEnd: edge.directed ? base.arrowEnd !== false : false,
      arrowSize: Number(base.arrowSize),
      visible: base.visible !== false,
      renderer,
    }
  }

  resolveLabel(env: StyleResolverEnv, id: string, defaultLabel: string, screen: Partial<NodeStyleContext>): ResolvedLabelPaint {
    const cfg = env.style.labels
    const ctx = this.nodeContext(env, id, screen)
    const flags = {
      disabled: ctx.isDisabled,
      focused: ctx.isFocused,
      selected: ctx.isSelected,
      hovered: ctx.isHovered,
      focusRelated: ctx.isFocusRelated && !ctx.isFocused,
      peripheral: ctx.isPeripheral,
    }
    let base = { ...cfg, ...pickState(cfg.states, flags) }
    const pub = this.nodeById.get(id) ?? freezeNode({ id, label: defaultLabel })

    const sz = env.style.semanticZoom
    if (sz.enabled) {
      const level = sz.levels?.[ctx.lod]
      if (level?.labels) base = applyPatch(base, level.labels as DeepPartial<typeof base>)
      if (ctx.isFocused && sz.levels?.focus?.labels) {
        base = applyPatch(base, sz.levels.focus.labels as DeepPartial<typeof base>)
      }
    }

    let text = defaultLabel
    if (env.labelFormatter) {
      try {
        text = env.labelFormatter(pub, ctx, defaultLabel)
      } catch (e) {
        this.reportStyleError(env, `label:${id}`, e instanceof Error ? e : new Error(String(e)))
      }
    }

    const scale = screen.projectedScale ?? 1
    let fontSize = Number(base.fontSize) / Math.max(scale, 0.25)
    fontSize = clamp(fontSize, cfg.minScreenFontSizePx, cfg.maxScreenFontSizePx)

    const maxChars = base.maxChars ?? cfg.maxChars
    const showFull =
      (ctx.isFocused && (base.showFullOnFocus ?? cfg.showFullOnFocus)) ||
      (ctx.isHovered && (base.showFullOnHover ?? cfg.showFullOnHover))
    if (!showFull && typeof maxChars === 'number' && maxChars > 0) {
      text = truncateLabelText(text, maxChars)
    }

    return {
      fontFamily: sanitizeFontFamily(base.fontFamily, cfg.fontFamily),
      fontSize,
      fontWeight: base.fontWeight ?? 400,
      color: sanitizeColor(base.color, cfg.color),
      background: base.background ? sanitizeColor(base.background, cfg.color) : null,
      opacity: Number(base.opacity),
      maxWidth: Number(base.maxWidth),
      visible: base.visible !== false,
      text,
    }
  }

  hyperbolicFromNode(n: unknown): number {
    const cache = (n as { cache?: { r?: number; x?: number; y?: number; re?: number; im?: number } }).cache
    return hyperbolicDistanceFromRadius(diskRadiusFromCache(cache))
  }
}