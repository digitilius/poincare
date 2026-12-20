import type { InternalGraph } from '../graph/model.js'
import type { PersistentSpanningProjection } from '../graph/spanning-tree.js'

export function graphDistanceUndirected(graph: InternalGraph, fromId: string, toId: string): number {
  if (fromId === toId) return 0
  const adj = new Map<string, string[]>()
  for (const e of graph.edges) {
    if (!adj.has(e.source)) adj.set(e.source, [])
    if (!adj.has(e.target)) adj.set(e.target, [])
    adj.get(e.source)!.push(e.target)
    adj.get(e.target)!.push(e.source)
  }
  const q: string[] = [fromId]
  const dist = new Map<string, number>([[fromId, 0]])
  while (q.length) {
    const cur = q.shift()!
    const d = dist.get(cur)!
    for (const nb of adj.get(cur) || []) {
      if (dist.has(nb)) continue
      if (nb === toId) return d + 1
      dist.set(nb, d + 1)
      q.push(nb)
    }
  }
  return Infinity
}

export function buildGraphDistanceMap(graph: InternalGraph, focusId: string): Map<string, number> {
  const out = new Map<string, number>()
  const adj = new Map<string, string[]>()
  for (const e of graph.edges) {
    if (!adj.has(e.source)) adj.set(e.source, [])
    if (!adj.has(e.target)) adj.set(e.target, [])
    adj.get(e.source)!.push(e.target)
    adj.get(e.target)!.push(e.source)
  }
  const q: string[] = [focusId]
  out.set(focusId, 0)
  while (q.length) {
    const cur = q.shift()!
    const d = out.get(cur)!
    for (const nb of adj.get(cur) || []) {
      if (out.has(nb)) continue
      out.set(nb, d + 1)
      q.push(nb)
    }
  }
  return out
}

export function treeDepthOf(
  persistent: PersistentSpanningProjection,
  nodeId: string,
  rootId = persistent.treeRootId,
): number {
  if (nodeId === rootId) return 0
  let depth = 0
  let cur: string | undefined = nodeId
  const seen = new Set<string>()
  while (cur && cur !== rootId) {
    if (seen.has(cur)) return Infinity
    seen.add(cur)
    depth++
    cur = persistent.parentMap.get(cur)
    if (depth > 100_000) return Infinity
  }
  return cur === rootId ? depth : Infinity
}

export type DegreeTriple = { degree: number; inDegree: number; outDegree: number }

export function buildAllNodeDegrees(graph: InternalGraph): Map<string, DegreeTriple> {
  const m = new Map<string, DegreeTriple>()
  for (const n of graph.nodes) m.set(n.id, { degree: 0, inDegree: 0, outDegree: 0 })
  for (const e of graph.edges) {
    const a = m.get(e.source)
    const b = m.get(e.target)
    if (!a || !b) continue
    if (!e.directed) {
      a.degree++
      a.outDegree++
      a.inDegree++
      b.degree++
      b.outDegree++
      b.inDegree++
      continue
    }
    a.outDegree++
    a.degree++
    b.inDegree++
    b.degree++
  }
  return m
}

export function nodeDegrees(graph: InternalGraph, id: string): { degree: number; inDegree: number; outDegree: number } {
  let inDegree = 0
  let outDegree = 0
  for (const e of graph.edges) {
    if (!e.directed) {
      if (e.source === id || e.target === id) {
        inDegree++
        outDegree++
      }
      continue
    }
    if (e.source === id) outDegree++
    if (e.target === id) inDegree++
  }
  return { degree: inDegree + outDegree, inDegree, outDegree }
}

export function hyperbolicDistanceFromRadius(diskRadius: number): number {
  const r = Math.min(0.9999, Math.max(0, diskRadius))
  return 2 * Math.atanh(r)
}

export function diskRadiusFromCache(
  cache: { x?: number; y?: number; r?: number; re?: number; im?: number } | null | undefined,
): number {
  if (!cache) return 0
  if (typeof cache.re === 'number' || typeof cache.im === 'number') {
    return Math.min(Math.hypot(cache.re ?? 0, cache.im ?? 0), 0.999999)
  }
  if (typeof cache.r === 'number' && cache.r > 0) return Math.min(cache.r, 0.999999)
  const x = cache.x ?? 0
  const y = cache.y ?? 0
  return Math.min(Math.hypot(x, y), 0.999999)
}