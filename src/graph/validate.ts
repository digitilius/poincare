import { PoincareGraphError } from '../errors.js'
import type { PoincareGraphInput, PoincareNodeId } from '../types.js'

const ID_RE = /^[^\s]+$/

export function validateGraph(input: PoincareGraphInput, initialFocus?: PoincareNodeId): PoincareGraphInput {
  if (!input.nodes.length) {
    throw new PoincareGraphError('EMPTY_GRAPH', 'graph has no nodes')
  }
  const nodeIds = new Set<string>()
  for (const n of input.nodes) {
    if (!n.id || !ID_RE.test(n.id)) {
      throw new PoincareGraphError('INVALID_ID', `invalid node id: ${String(n.id)}`)
    }
    if (nodeIds.has(n.id)) {
      throw new PoincareGraphError('DUPLICATE_NODE_ID', `duplicate node id: ${n.id}`)
    }
    nodeIds.add(n.id)
  }
  const edgeIds = new Set<string>()
  for (const e of input.edges) {
    if (!e.id || !ID_RE.test(e.id)) {
      throw new PoincareGraphError('INVALID_ID', `invalid edge id: ${String(e.id)}`)
    }
    if (edgeIds.has(e.id)) {
      throw new PoincareGraphError('DUPLICATE_EDGE_ID', `duplicate edge id: ${e.id}`)
    }
    edgeIds.add(e.id)
    if (!nodeIds.has(e.source) || !nodeIds.has(e.target)) {
      throw new PoincareGraphError(
        'MISSING_EDGE_ENDPOINT',
        `edge ${e.id} references missing node (${e.source} -> ${e.target})`,
      )
    }
  }
  if (initialFocus !== undefined && !nodeIds.has(initialFocus)) {
    throw new PoincareGraphError('UNKNOWN_INITIAL_FOCUS', `initial focus not in graph: ${initialFocus}`)
  }
  return input
}