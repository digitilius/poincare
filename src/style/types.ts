import type { PoincareEdge, PoincareEdgeRelation, PoincareNode } from '../types.js'

export type PoincareThemeName = 'light' | 'dark' | 'classic' | 'minimal'

export type NodeShape = 'circle' | 'square' | 'diamond' | 'triangle' | 'rounded-rect'
export type LabelPosition = 'auto' | 'center' | 'outside' | 'right'
export type EdgeGeometry = 'geodesic'

export type SemanticZoomLevel = 'peripheral' | 'near' | 'detailed'

export type SemanticZoomMetric = 'diskRadius' | 'hyperbolicDistance' | 'screenRadiusPx' | 'graphDistance'

export interface SemanticZoomLevelOverride {
  nodes?: Partial<
    Pick<NodeStyle, 'shape' | 'radius' | 'size' | 'visible' | 'opacity' | 'strokeWidth' | 'haloWidth'>
  > & {
    imageVisible?: boolean
    iconVisible?: boolean
    renderer?: string
  }
  labels?: Partial<Pick<LabelStyle, 'visible' | 'maxChars' | 'opacity' | 'fontSize'>>
  edges?: Partial<Pick<EdgeStyle, 'visible' | 'opacity' | 'width' | 'dashArray' | 'renderer'>>
}

export interface SemanticZoomStyle {
  enabled?: boolean
  metric?: SemanticZoomMetric
  detailedThreshold?: number
  nearThreshold?: number
  hysteresis?: number
  levels?: {
    peripheral?: SemanticZoomLevelOverride
    near?: SemanticZoomLevelOverride
    detailed?: SemanticZoomLevelOverride
    focus?: SemanticZoomLevelOverride
  }
}

export type NodeVisualState =
  | 'default'
  | 'focused'
  | 'selected'
  | 'hovered'
  | 'focusRelated'
  | 'peripheral'
  | 'disabled'

export type EdgeVisualState = NodeVisualState

export interface DiskStyle {
  background: string
  borderColor: string
  borderWidth: number
  borderVisible: boolean
  backgroundGradient: string | null
  padding: number
}

export interface NodeStateStyle {
  fill?: string
  stroke?: string
  strokeWidth?: number
  opacity?: number
  haloColor?: string
  haloWidth?: number
  visible?: boolean
}

export interface NodeStyle {
  shape: NodeShape
  radius: number
  size: number
  fill: string
  stroke: string
  strokeWidth: number
  opacity: number
  haloColor: string
  haloWidth: number
  visible: boolean
  image: string | null
  icon: string | null
  renderer: string
  minScreenRadiusPx: number
  maxScreenRadiusPx: number
  states: {
    default: NodeStateStyle
    focused: NodeStateStyle
    selected: NodeStateStyle
    hovered: NodeStateStyle
    focusRelated: NodeStateStyle
    peripheral: NodeStateStyle
    disabled: NodeStateStyle
  }
}

export interface EdgeStateStyle {
  stroke?: string
  width?: number
  opacity?: number
  dashArray?: string
  arrowStart?: boolean
  arrowEnd?: boolean
  visible?: boolean
}

export interface EdgeStyle {
  stroke: string
  width: number
  opacity: number
  dashArray: string
  arrowStart: boolean
  arrowEnd: boolean
  arrowSize: number
  visible: boolean
  renderer: string
  geometry: EdgeGeometry
  minScreenWidthPx: number
  maxScreenWidthPx: number
  tree: EdgeStateStyle
  nonTree: EdgeStateStyle
  incoming: EdgeStateStyle
  outgoing: EdgeStateStyle
  mutual: EdgeStateStyle
  states: {
    default: EdgeStateStyle
    focused: EdgeStateStyle
    selected: EdgeStateStyle
    hovered: EdgeStateStyle
    focusRelated: EdgeStateStyle
    peripheral: EdgeStateStyle
    disabled: EdgeStateStyle
  }
}

export interface LabelStateStyle {
  color?: string
  background?: string
  opacity?: number
  fontSize?: number
  fontWeight?: string | number
  visible?: boolean
}

export interface LabelStyle {
  fontFamily: string
  fontSize: number
  fontWeight: string | number
  color: string
  background: string | null
  opacity: number
  maxWidth: number
  maxChars: number | null
  showFullOnHover: boolean
  showFullOnFocus: boolean
  maxVisible: number | null
  position: LabelPosition
  priority: number
  visible: boolean
  minScreenFontSizePx: number
  maxScreenFontSizePx: number
  states: {
    default: LabelStateStyle
    focused: LabelStateStyle
    selected: LabelStateStyle
    hovered: LabelStateStyle
    focusRelated: LabelStateStyle
    peripheral: LabelStateStyle
    disabled: LabelStateStyle
  }
}

export interface AnimationStyle {
  duration: number
  easing: string
  enableTransitions: boolean
  labelFade: boolean
  disableOptional: boolean
}

export interface TypeRuleNode {
  match: { type?: string; metadataKey?: string; metadataValue?: unknown }
  style: Partial<NodeStyle>
}

export interface TypeRuleEdge {
  match: { relation?: PoincareEdgeRelation }
  style: Partial<EdgeStyle>
}

export interface PoincareStyleRules {
  nodes: TypeRuleNode[]
  edges: TypeRuleEdge[]
}

export interface PoincareStyleConfig {
  version: 1
  disk: DiskStyle
  nodes: NodeStyle
  edges: EdgeStyle
  labels: LabelStyle
  animation: AnimationStyle
  semanticZoom: SemanticZoomStyle
  rules: PoincareStyleRules
}

export type DeepPartial<T> = T extends object ? { [K in keyof T]?: DeepPartial<T[K]> } : T

/** Partial style patch; `null` on a leaf resets that value to the current theme default. */
export type NullableDeepPartial<T> = T extends object
  ? { [K in keyof T]?: NullableDeepPartial<T[K]> | null }
  : T | null

export type PoincareStyleInput = NullableDeepPartial<
  Omit<PoincareStyleConfig, 'version'> & { rules?: NullableDeepPartial<PoincareStyleRules> }
>

export interface NodeStyleContext {
  isFocused: boolean
  isSelected: boolean
  isHovered: boolean
  isFocusRelated: boolean
  isPeripheral: boolean
  isDisabled: boolean
  graphDistance: number
  treeDepth: number
  hyperbolicDistance: number
  screenDistance: number
  diskRadius: number
  projectedScale: number
  screenRadiusPx: number
  degree: number
  inDegree: number
  outDegree: number
  lod: SemanticZoomLevel
}

export interface EdgeStyleContext {
  isTreeEdge: boolean
  isIncomingToFocus: boolean
  isOutgoingFromFocus: boolean
  isMutualWithFocus: boolean
  isFocusRelated: boolean
  isSelectedRelated: boolean
  isHovered: boolean
  sourceDistance: number
  targetDistance: number
  relation: PoincareEdgeRelation
  directed: boolean
}

export type NodeStyleFn = (node: PoincareNode, ctx: NodeStyleContext) => DeepPartial<ResolvedNodePaint> | void
export type EdgeStyleFn = (edge: PoincareEdge, ctx: EdgeStyleContext) => DeepPartial<ResolvedEdgePaint> | void
export type LabelFormatter = (node: PoincareNode, ctx: NodeStyleContext, defaultLabel: string) => string

export interface ResolvedNodeStyle {
  shape: NodeShape
  fill: string
  stroke: string
  strokeWidth: number
  opacity: number
  haloColor: string
  haloWidth: number
  visible: boolean
  image: string | null
  icon: string | null
  renderer: string
  screenRadiusPx: number
  modelRadius: number
  sizeFactor: number
}

/** @deprecated alias */
export type ResolvedNodePaint = ResolvedNodeStyle

export interface ResolvedEdgeStyle {
  stroke: string
  width: number
  opacity: number
  dashArray: string
  arrowStart: boolean
  arrowEnd: boolean
  arrowSize: number
  visible: boolean
  renderer: string
}

/** @deprecated alias */
export type ResolvedEdgePaint = ResolvedEdgeStyle

export interface NodeRenderContext {
  node: PoincareNode
  style: ResolvedNodeStyle
  state: NodeVisualState
  lod: SemanticZoomLevel
  radius: number
  screenRadiusPx: number
  projectedScale: number
}

export interface EdgeRenderContext {
  edge: PoincareEdge
  style: ResolvedEdgeStyle
  state: EdgeVisualState
  pathD: string
  source: { x: number; y: number }
  target: { x: number; y: number }
}

export interface NodeRenderer {
  mount(host: SVGGElement, ctx: NodeRenderContext): void
  update(host: SVGGElement, ctx: NodeRenderContext): void
  dispose?(host: SVGGElement): void
}

export interface EdgeRenderer {
  mount(host: SVGGElement, ctx: EdgeRenderContext): void
  update(host: SVGGElement, ctx: EdgeRenderContext): void
  dispose?(host: SVGGElement): void
}

export interface ResolvedLabelPaint {
  fontFamily: string
  fontSize: number
  fontWeight: string | number
  color: string
  background: string | null
  opacity: number
  maxWidth: number
  visible: boolean
  text: string
}

export interface StyleExportDocument {
  version: 1
  theme?: PoincareThemeName
  style: PoincareStyleConfig
  functionsOmitted?: true
}