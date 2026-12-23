export type PoincareNodeId = string
export type PoincareEdgeId = string
export type PoincareEdgeRelation = string

export interface PoincareNode {
  id: PoincareNodeId
  label: string
  metadata?: Record<string, unknown>
}

export interface PoincareEdge {
  id: PoincareEdgeId
  source: PoincareNodeId
  target: PoincareNodeId
  directed: boolean
  relation: PoincareEdgeRelation
  metadata?: Record<string, unknown>
}

export interface PoincareGraphInput {
  nodes: PoincareNode[]
  edges: PoincareEdge[]
}

export type PoincareNeighborRole = 'incoming' | 'outgoing' | 'both' | 'undirected'

export type PoincareAbsenceReason =
  | 'hub-filtered'
  | 'not-in-mounted-component'
  | 'geometrically-culled'
  | 'too-small'

export interface PoincareNeighborhoodEntry {
  id: PoincareNodeId
  label: string
  role: PoincareNeighborRole
  mounted: boolean
  visibleInView: boolean
}

export interface PoincareNeighborhood {
  focusId: PoincareNodeId
  incoming: PoincareNeighborhoodEntry[]
  outgoing: PoincareNeighborhoodEntry[]
  both: PoincareNeighborhoodEntry[]
  undirected: PoincareNeighborhoodEntry[]
  hiddenHubs: PoincareNeighborhoodEntry[]
  missingFromViewCount: number
  missing: Array<{ id: PoincareNodeId; label: string; reason: PoincareAbsenceReason }>
}

export interface PoincareHubContext {
  node: PoincareNode
  undirectedDegree: number
  graph: PoincareGraphInput
}

export interface PoincareHubPolicy {
  isHub(ctx: PoincareHubContext): boolean
}

export interface PoincareMountPolicy {
  sessionRootId?: PoincareNodeId
  hubPolicy?: PoincareHubPolicy
  restrictToSessionComponent?: boolean
}

export type PoincareEdgesMode = 'focus' | 'tree' | 'none' | 'all'
export type PoincareHubsMode = 'show' | 'hide'
export type PoincareLabelsMode = 'priority' | 'default' | 'off'
export type PoincareNodesMode = 'all' | 'culled'

export interface PoincareViewOptions {
  edges: PoincareEdgesMode
  hubs: PoincareHubsMode
  labels: PoincareLabelsMode
  nodes: PoincareNodesMode
}

export const DEFAULT_VIEW_OPTIONS: PoincareViewOptions = {
  edges: 'focus',
  hubs: 'show',
  labels: 'priority',
  nodes: 'all',
}

export interface PoincareDiagnostics {
  focusId: PoincareNodeId
  visualCenterId: PoincareNodeId | null
  mountedNodeCount: number
  rebuildCount: number
  styleEpoch: number
  lastMechanism: string | null
  renderedCenterDistance: number | null
  initialMountMs: number | null
  options: PoincareViewOptions
  theme: string
}

export interface PoincareFocusOptions {
  pushHistory?: boolean
}

export interface PoincareFocusResult {
  focusId: PoincareNodeId
  mechanism: string | null
  renderedCenterDistance: number | null
  rebuildCount: number
}

export interface PoincareScaleBounds {
  min: number
  max: number
  initial: number
}

export interface PoincareScaleOptions {
  animate?: boolean
}

export interface PoincareViewerOptions {
  container: HTMLElement
  graph: PoincareGraphInput
  initialFocus?: PoincareNodeId
  mount?: PoincareMountPolicy
  view?: Partial<PoincareViewOptions>
  theme?: import('./style/types.js').PoincareThemeName
  style?: import('./style/types.js').PoincareStyleInput
  width?: number
  height?: number
}

export type PoincareEventMap = {
  ready: undefined
  focusChanged: { focusId: PoincareNodeId; previousFocusId: PoincareNodeId }
  neighborhoodChanged: PoincareNeighborhood
  historyChanged: { canBack: boolean; canForward: boolean }
  optionsChanged: PoincareViewOptions
  selectionChange: { selection: PoincareNodeId[] }
  scaleChanged: { scale: number; min: number; max: number }
  error: { error: Error }
  destroyed: undefined
}