import type { PoincareHubPolicy, PoincareMountPolicy } from '../types.js'
import { PoincareError } from '../errors.js'
import { buildPersistentSpanningTree, deterministicWeakComponentRoot } from './spanning-tree.js'
import {
  computeUndirectedDegrees,
  indexGraph,
  subgraph,
  weakComponentContaining,
  type InternalGraph,
} from './model.js'
import type { PoincareGraphInput, PoincareNodeId } from '../types.js'

export interface MountResult {
  mountGraph: InternalGraph
  droppedHubIds: PoincareNodeId[]
  disconnectedAfterFilter: PoincareNodeId[]
  sessionRootId: PoincareNodeId
}

const noHubs: PoincareHubPolicy = { isHub: () => false }

export function resolveSessionRoot(
  graph: InternalGraph,
  mount?: PoincareMountPolicy,
  initialFocus?: PoincareNodeId,
): PoincareNodeId {
  if (mount?.sessionRootId) return mount.sessionRootId
  if (initialFocus) return initialFocus
  return [...graph.nodes].sort((a, b) => a.id.localeCompare(b.id))[0]!.id
}

export function buildMountGraph(
  full: PoincareGraphInput,
  sessionRootId: PoincareNodeId,
  hubsMode: 'show' | 'hide',
  mount?: PoincareMountPolicy,
): MountResult {
  const fullGraph = indexGraph(full)
  const hubPolicy = mount?.hubPolicy ?? noHubs
  const degrees = computeUndirectedDegrees(fullGraph)
  const droppedHubIds: PoincareNodeId[] = []
  const kept = new Set<PoincareNodeId>()

  for (const n of fullGraph.nodes) {
    const d = degrees.get(n.id) ?? 0
    const isHub = hubPolicy.isHub({ node: n, undirectedDegree: d, graph: full })
    if (hubsMode === 'hide' && isHub) droppedHubIds.push(n.id)
    else kept.add(n.id)
  }
  droppedHubIds.sort()

  let mountIds: Set<PoincareNodeId>
  const disconnectedAfterFilter: PoincareNodeId[] = []

  if (hubsMode === 'show') {
    mountIds = kept
  } else {
    if (!kept.has(sessionRootId)) {
      throw new PoincareError('SESSION_ROOT_FILTERED', `session root filtered as hub: ${sessionRootId}`)
    }
    mountIds = weakComponentContaining(fullGraph, sessionRootId, kept)
    if (mount?.restrictToSessionComponent !== false) {
      for (const id of kept) {
        if (!mountIds.has(id)) disconnectedAfterFilter.push(id)
      }
      disconnectedAfterFilter.sort()
    }
  }

  return {
    mountGraph: subgraph(fullGraph, mountIds),
    droppedHubIds,
    disconnectedAfterFilter,
    sessionRootId,
  }
}

export function isHiddenHub(
  full: PoincareGraphInput,
  nodeId: PoincareNodeId,
  hubsMode: 'show' | 'hide',
  mount?: PoincareMountPolicy,
): boolean {
  if (hubsMode === 'show') return false
  const g = indexGraph(full)
  const hubPolicy = mount?.hubPolicy ?? noHubs
  const n = g.nodeById.get(nodeId)
  if (!n) return false
  const d = computeUndirectedDegrees(g).get(nodeId) ?? 0
  return hubPolicy.isHub({ node: n, undirectedDegree: d, graph: full })
}

/** Mount only the weak component containing `targetId` (hub filtering applied). */
export function buildMountGraphForFocus(
  full: PoincareGraphInput,
  targetId: PoincareNodeId,
  hubsMode: 'show' | 'hide',
  mount?: PoincareMountPolicy,
): MountResult {
  const fullGraph = indexGraph(full)
  const hubPolicy = mount?.hubPolicy ?? noHubs
  const degrees = computeUndirectedDegrees(fullGraph)
  const droppedHubIds: PoincareNodeId[] = []
  const kept = new Set<PoincareNodeId>()

  for (const n of fullGraph.nodes) {
    const d = degrees.get(n.id) ?? 0
    const isHub = hubPolicy.isHub({ node: n, undirectedDegree: d, graph: full })
    if (hubsMode === 'hide' && isHub) droppedHubIds.push(n.id)
    else kept.add(n.id)
  }
  droppedHubIds.sort()

  if (!kept.has(targetId)) {
    throw new PoincareError('FOCUS_HIDDEN_HUB', targetId)
  }

  const mountIds = weakComponentContaining(fullGraph, targetId, kept)
  const mountGraph = subgraph(fullGraph, mountIds)
  const treeRootId = deterministicWeakComponentRoot(mountGraph, targetId)

  return {
    mountGraph,
    droppedHubIds,
    disconnectedAfterFilter: [],
    sessionRootId: treeRootId,
  }
}

export function mountStatsVertexCount(mountGraph: InternalGraph, sessionRootId: PoincareNodeId): number {
  const p = buildPersistentSpanningTree(mountGraph, sessionRootId)
  return p.vertexIds.length
}