export interface SimpleGraph {
  nodes: Array<{ id: string; label: string; metadata?: Record<string, unknown> }>
  edges: Array<{ source: string; target: string }>
}

export function weaklyConnectedComponents(graph: SimpleGraph): number {
  const ids = new Set(graph.nodes.map((n) => n.id))
  const adj = new Map<string, string[]>()
  for (const id of ids) adj.set(id, [])
  for (const e of graph.edges) {
    if (!ids.has(e.source) || !ids.has(e.target)) continue
    adj.get(e.source)!.push(e.target)
    adj.get(e.target)!.push(e.source)
  }
  const seen = new Set<string>()
  let components = 0
  for (const id of ids) {
    if (seen.has(id)) continue
    components += 1
    const stack = [id]
    seen.add(id)
    while (stack.length) {
      const u = stack.pop()!
      for (const v of adj.get(u) ?? []) {
        if (!seen.has(v)) {
          seen.add(v)
          stack.push(v)
        }
      }
    }
  }
  return components
}

export function reachableFrom(graph: SimpleGraph, rootId: string): Set<string> {
  const ids = new Set(graph.nodes.map((n) => n.id))
  const adj = new Map<string, string[]>()
  for (const id of ids) adj.set(id, [])
  for (const e of graph.edges) {
    adj.get(e.source)?.push(e.target)
    adj.get(e.target)?.push(e.source)
  }
  const seen = new Set<string>()
  const stack = [rootId]
  while (stack.length) {
    const u = stack.pop()!
    if (seen.has(u)) continue
    seen.add(u)
    for (const v of adj.get(u) ?? []) {
      if (!seen.has(v)) stack.push(v)
    }
  }
  return seen
}

export function bareWikidataQidLabels(graph: SimpleGraph): string[] {
  const bad: string[] = []
  for (const n of graph.nodes) {
    if (/^Q\d+$/.test(n.label.trim())) bad.push(n.id)
  }
  return bad
}