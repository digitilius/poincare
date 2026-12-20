import type { InternalGraph } from './model.js'
import type { PoincareNodeId } from '../types.js'

export interface PersistentSpanningProjection {
  treeRootId: PoincareNodeId
  d3Root: { name: string; data: Record<string, unknown>; children?: unknown[] }
  vertexIds: PoincareNodeId[]
  treeEdgeIds: Set<string>
  parentMap: Map<PoincareNodeId, PoincareNodeId>
  depth: Map<PoincareNodeId, number>
}

function adjacency(graph: InternalGraph) {
  const m = new Map<
    PoincareNodeId,
    { neighbor: PoincareNodeId; edgeId: string; directed: boolean; forward: boolean }[]
  >()
  const add = (a: PoincareNodeId, b: PoincareNodeId, edgeId: string, directed: boolean, forward: boolean) => {
    if (!m.has(a)) m.set(a, [])
    m.get(a)!.push({ neighbor: b, edgeId, directed, forward })
  }
  for (const e of graph.edges) {
    const isSelf = e.source === e.target
    if (isSelf) continue
    add(e.source, e.target, e.id, e.directed, true)
    if (!e.directed) add(e.target, e.source, e.id, false, false)
    else add(e.target, e.source, e.id, true, false)
  }
  return m
}

export function buildPersistentSpanningTree(graph: InternalGraph, treeRootId: PoincareNodeId): PersistentSpanningProjection {
  if (!graph.nodeById.has(treeRootId)) {
    throw new Error(`tree root ${treeRootId} not in graph`)
  }
  const adj = adjacency(graph)
  const parent = new Map<PoincareNodeId, PoincareNodeId>()
  const parentEdge = new Map<PoincareNodeId, string>()
  const depth = new Map<PoincareNodeId, number>()
  const queue: PoincareNodeId[] = [treeRootId]
  parent.set(treeRootId, '')
  depth.set(treeRootId, 0)

  while (queue.length) {
    const u = queue.shift()!
    for (const { neighbor, edgeId } of adj.get(u) || []) {
      if (parent.has(neighbor)) continue
      parent.set(neighbor, u)
      parentEdge.set(neighbor, edgeId)
      depth.set(neighbor, (depth.get(u) || 0) + 1)
      queue.push(neighbor)
    }
  }

  const childrenOf = new Map<PoincareNodeId, PoincareNodeId[]>()
  for (const [id, p] of parent) {
    if (!p) continue
    if (!childrenOf.has(p)) childrenOf.set(p, [])
    childrenOf.get(p)!.push(id)
  }

  const treeEdgeIds = new Set<string>(parentEdge.values())

  function build(id: PoincareNodeId): { name: string; data: Record<string, unknown>; children?: unknown[] } {
    const v = graph.nodeById.get(id)!
    const kids = (childrenOf.get(id) || []).sort().map(build)
    return {
      name: id,
      data: { graphId: id, label: v.label },
      children: kids.length ? kids : undefined,
    }
  }

  return {
    treeRootId,
    d3Root: build(treeRootId),
    vertexIds: [...parent.keys()],
    treeEdgeIds,
    parentMap: parent,
    depth,
  }
}

export function weakComponentVertexIds(graph: InternalGraph, seed: PoincareNodeId): PoincareNodeId[] {
  if (!graph.nodeById.has(seed)) return []
  const allowed = new Set(graph.nodes.map((n) => n.id))
  const adj = adjacency(graph)
  const seen = new Set<PoincareNodeId>()
  const queue = [seed]
  seen.add(seed)
  while (queue.length) {
    const u = queue.shift()!
    for (const { neighbor } of adj.get(u) || []) {
      if (allowed.has(neighbor) && !seen.has(neighbor)) {
        seen.add(neighbor)
        queue.push(neighbor)
      }
    }
  }
  return [...seen].sort()
}

export function deterministicWeakComponentRoot(graph: InternalGraph, targetId: PoincareNodeId): PoincareNodeId {
  const ids = weakComponentVertexIds(graph, targetId)
  if (!ids.length) throw new Error(`vertex ${targetId} not in graph`)
  return ids[0]!
}

export function canonicalSpanningTreeRoot(
  graph: InternalGraph,
  targetId: PoincareNodeId,
  sessionTreeRoot: PoincareNodeId,
): PoincareNodeId {
  const main = new Set(weakComponentVertexIds(graph, sessionTreeRoot))
  if (main.has(targetId)) return sessionTreeRoot
  return deterministicWeakComponentRoot(graph, targetId)
}