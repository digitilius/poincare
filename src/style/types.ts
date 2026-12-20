import type { PoincareEdge, PoincareEdgeRelation, PoincareNode } from '../types.js'

export type PoincareThemeName = 'light' | 'dark' | 'classic' | 'minimal'

export type NodeShape = 'circle' | 'square' | 'diamond' | 'triangle' | 'rounded-rect'
export type LabelPosition = 'auto' | 'center' | 'outside' | 'right'
export type EdgeGeometry = 'geodesic'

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

export interface ResolvedNodePaint {
  shape: NodeShape
  fill: string
  stroke: string
  strokeWidth: number
  opacity: number
  haloColor: string
  haloWidth: number
  visible: boolean
  screenRadiusPx: number
  /** Hypertree model-space node radius (`circle` `r` before scale). */
  modelRadius: number
  sizeFactor: number
}

export interface ResolvedEdgePaint {
  stroke: string
  width: number
  opacity: number
  dashArray: string
  arrowStart: boolean
  arrowEnd: boolean
  arrowSize: number
  visible: boolean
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