import type {
  PoincareGraphInput,
  PoincareMountPolicy,
  PoincareNeighborRole,
  PoincareNeighborhood,
  PoincareNeighborhoodEntry,
  PoincareNodeId,
} from '../types.js'
import { indexGraph } from './model.js'
import { isHiddenHub } from './mount.js'

export interface NeighborhoodViewContext {
  mountedSet: Set<PoincareNodeId>
  hubsMode: 'show' | 'hide'
  mount?: PoincareMountPolicy
  visibleInView: (id: PoincareNodeId) => boolean
}

function neighborRoles(
  graph: ReturnType<typeof indexGraph>,
  focusId: PoincareNodeId,
): Map<PoincareNodeId, PoincareNeighborRole> {
  const incoming = new Set<PoincareNodeId>()
  const outgoing = new Set<PoincareNodeId>()
  const undirected = new Set<PoincareNodeId>()

  for (const e of graph.edges) {
    if (e.source === focusId && e.target === focusId) continue
    if (!e.directed) {
      if (e.source === focusId) undirected.add(e.target)
      if (e.target === focusId) undirected.add(e.source)
      continue
    }
    if (e.target === focusId) incoming.add(e.source)
    if (e.source === focusId) outgoing.add(e.target)
  }

  const roles = new Map<PoincareNodeId, PoincareNeighborRole>()
  for (const id of incoming) {
    if (outgoing.has(id)) roles.set(id, 'both')
    else roles.set(id, 'incoming')
  }
  for (const id of outgoing) {
    if (!roles.has(id)) roles.set(id, 'outgoing')
  }
  for (const id of undirected) {
    if (!roles.has(id)) roles.set(id, 'undirected')
  }
  return roles
}

function sortEntries(a: PoincareNeighborhoodEntry, b: PoincareNeighborhoodEntry): number {
  const lc = a.label.localeCompare(b.label)
  return lc !== 0 ? lc : a.id.localeCompare(b.id)
}

export function buildNeighborhood(
  fullGraph: PoincareGraphInput,
  focusId: PoincareNodeId,
  ctx: NeighborhoodViewContext,
): PoincareNeighborhood {
  const g = indexGraph(fullGraph)
  const roles = neighborRoles(g, focusId)
  const incoming: PoincareNeighborhoodEntry[] = []
  const outgoing: PoincareNeighborhoodEntry[] = []
  const both: PoincareNeighborhoodEntry[] = []
  const undirected: PoincareNeighborhoodEntry[] = []
  const hiddenHubs: PoincareNeighborhoodEntry[] = []
  const missing: PoincareNeighborhood['missing'] = []
  let missingFromViewCount = 0

  for (const [id, role] of roles) {
    const node = g.nodeById.get(id)
    const label = node?.label ?? id
    const hub = isHiddenHub(fullGraph, id, ctx.hubsMode, ctx.mount)
    const mounted = ctx.mountedSet.has(id)
    const visibleInView = mounted ? ctx.visibleInView(id) : false

    const entry: PoincareNeighborhoodEntry = { id, label, role, mounted, visibleInView }
    if (hub) {
      hiddenHubs.push(entry)
      continue
    }
    if (!mounted) {
      missing.push({ id, label, reason: 'not-in-mounted-component' })
      continue
    }
    if (!visibleInView) {
      missingFromViewCount++
      missing.push({ id, label, reason: 'too-small' })
    }
    if (role === 'both') both.push(entry)
    else if (role === 'incoming') incoming.push(entry)
    else if (role === 'outgoing') outgoing.push(entry)
    else undirected.push(entry)
  }

  incoming.sort(sortEntries)
  outgoing.sort(sortEntries)
  both.sort(sortEntries)
  undirected.sort(sortEntries)
  hiddenHubs.sort(sortEntries)

  return {
    focusId,
    incoming,
    outgoing,
    both,
    undirected,
    hiddenHubs,
    missingFromViewCount,
    missing,
  }
}