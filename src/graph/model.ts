import type { PoincareEdge, PoincareGraphInput, PoincareNode, PoincareNodeId } from '../types.js'

export interface InternalGraph {
  nodes: PoincareNode[]
  edges: PoincareEdge[]
  nodeById: Map<PoincareNodeId, PoincareNode>
}

export function indexGraph(input: PoincareGraphInput): InternalGraph {
  const nodeById = new Map(input.nodes.map((n) => [n.id, n]))
  return { nodes: input.nodes, edges: input.edges, nodeById }
}

export function undirectedNeighborSet(graph: InternalGraph, nodeId: PoincareNodeId): Set<PoincareNodeId> {
  const s = new Set<PoincareNodeId>()
  for (const e of graph.edges) {
    if (e.source === nodeId) s.add(e.target)
    if (e.target === nodeId) s.add(e.source)
  }
  return s
}

export function computeUndirectedDegrees(graph: InternalGraph): Map<PoincareNodeId, number> {
  const neighbors = new Map<PoincareNodeId, Set<PoincareNodeId>>()
  for (const n of graph.nodes) neighbors.set(n.id, new Set())
  for (const e of graph.edges) {
    neighbors.get(e.source)!.add(e.target)
    neighbors.get(e.target)!.add(e.source)
  }
  const out = new Map<PoincareNodeId, number>()
  for (const [id, set] of neighbors) out.set(id, set.size)
  return out
}

export function weakComponentContaining(
  graph: InternalGraph,
  rootId: PoincareNodeId,
  allowed: Set<PoincareNodeId>,
): Set<PoincareNodeId> {
  const adj = new Map<PoincareNodeId, PoincareNodeId[]>()
  for (const id of allowed) adj.set(id, [])
  for (const e of graph.edges) {
    if (!allowed.has(e.source) || !allowed.has(e.target)) continue
    adj.get(e.source)!.push(e.target)
    adj.get(e.target)!.push(e.source)
  }
  const seen = new Set<PoincareNodeId>()
  const q = [rootId]
  seen.add(rootId)
  while (q.length) {
    const u = q.shift()!
    for (const v of adj.get(u) || []) {
      if (!seen.has(v)) {
        seen.add(v)
        q.push(v)
      }
    }
  }
  return seen
}

export function subgraph(graph: InternalGraph, keep: Set<PoincareNodeId>): InternalGraph {
  const nodes = graph.nodes.filter((n) => keep.has(n.id))
  const edges = graph.edges.filter((e) => keep.has(e.source) && keep.has(e.target))
  return indexGraph({ nodes, edges })
}