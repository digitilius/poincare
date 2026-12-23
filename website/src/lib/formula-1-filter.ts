import type { PoincareGraphInput, PoincareEdge } from '@digitilius/poincare'

export type Formula1EraId =
  | 'all'
  | '1950-1960'
  | '1961-1977'
  | '1978-1993'
  | '1994-2008'
  | '2009-2021'
  | '2022-2026'

export const FORMULA1_ERAS: { id: Formula1EraId; label: string; from?: number; to?: number }[] = [
  { id: 'all', label: 'All seasons' },
  { id: '1950-1960', label: '1950–1960', from: 1950, to: 1960 },
  { id: '1961-1977', label: '1961–1977', from: 1961, to: 1977 },
  { id: '1978-1993', label: '1978–1993', from: 1978, to: 1993 },
  { id: '1994-2008', label: '1994–2008', from: 1994, to: 2008 },
  { id: '2009-2021', label: '2009–2021', from: 2009, to: 2021 },
  { id: '2022-2026', label: '2022–2026', from: 2022, to: 2026 },
]

function eraBounds(era: Formula1EraId): { from: number; to: number } | null {
  const row = FORMULA1_ERAS.find((e) => e.id === era)
  if (!row || row.from == null || row.to == null) return null
  return { from: row.from, to: row.to }
}

function yearsOverlap(
  from: number | undefined,
  to: number | undefined,
  era: { from: number; to: number } | null,
): boolean {
  if (!era) return true
  const yf = from ?? era.from
  const yt = to ?? era.to
  return yf <= era.to && yt >= era.from
}

function edgeYearsIntersect(
  years: number[] | undefined,
  era: { from: number; to: number } | null,
): boolean {
  if (!era) return true
  if (!years?.length) return true
  return years.some((y) => y >= era.from && y <= era.to)
}

function nodeType(node: { metadata?: Record<string, unknown> }): string | undefined {
  return node.metadata?.type as string | undefined
}

export function nodeDegreeInGraph(graph: PoincareGraphInput, nodeId: string): number {
  let d = 0
  for (const e of graph.edges) {
    if (e.source === nodeId || e.target === nodeId) d++
  }
  return d
}

export function largestWeakComponentIds(graph: PoincareGraphInput): Set<string> {
  const ids = new Set(graph.nodes.map((n) => n.id))
  const adj = new Map<string, string[]>()
  for (const id of ids) adj.set(id, [])
  for (const e of graph.edges) {
    if (!ids.has(e.source) || !ids.has(e.target)) continue
    adj.get(e.source)!.push(e.target)
    adj.get(e.target)!.push(e.source)
  }
  let best = new Set<string>()
  const seen = new Set<string>()
  for (const start of ids) {
    if (seen.has(start)) continue
    const comp = new Set<string>()
    const stack = [start]
    while (stack.length) {
      const u = stack.pop()!
      if (comp.has(u)) continue
      comp.add(u)
      seen.add(u)
      for (const v of adj.get(u) ?? []) {
        if (!comp.has(v)) stack.push(v)
      }
    }
    if (comp.size > best.size) best = comp
  }
  return best
}

export const FORMULA1_ALONSO_FOCUS = 'driver:fernando-alonso'

/** Pick a focus node with incident edges in the filtered graph. */
export function pickFormula1Focus(graph: PoincareGraphInput, currentFocusId?: string): string {
  const ids = new Set(graph.nodes.map((n) => n.id))

  const ifConnected = (id: string | undefined): string | null => {
    if (!id || !ids.has(id)) return null
    return nodeDegreeInGraph(graph, id) > 0 ? id : null
  }

  const keepCurrent = ifConnected(currentFocusId)
  if (keepCurrent) return keepCurrent

  const alonso = ifConnected(FORMULA1_ALONSO_FOCUS)
  if (alonso) return alonso

  const component = largestWeakComponentIds(graph)
  let bestId = graph.nodes.find((n) => component.has(n.id))?.id ?? graph.nodes[0]?.id ?? FORMULA1_ALONSO_FOCUS
  let bestDeg = -1
  for (const n of graph.nodes) {
    if (!component.has(n.id)) continue
    const deg = nodeDegreeInGraph(graph, n.id)
    if (deg > bestDeg) {
      bestDeg = deg
      bestId = n.id
    }
  }
  return bestId
}

export function synthesizeTeammateEdges(
  full: PoincareGraphInput,
  keptDriverIds: Set<string>,
  era: { from: number; to: number } | null,
): PoincareEdge[] {
  const droveFor = full.edges.filter((e) => e.relation === 'drove_for')
  const byConstructor = new Map<string, Array<{ driverId: string; years: number[] }>>()
  for (const e of droveFor) {
    const driverId = e.source.startsWith('driver:') ? e.source : e.target
    const constructorId = e.source.startsWith('constructor:') ? e.source : e.target
    if (!keptDriverIds.has(driverId)) continue
    const years = (e.metadata as { years?: number[] })?.years ?? []
    if (!edgeYearsIntersect(years, era)) continue
    if (!byConstructor.has(constructorId)) byConstructor.set(constructorId, [])
    byConstructor.get(constructorId)!.push({ driverId, years })
  }

  const edges: PoincareEdge[] = []
  const seen = new Set<string>()
  for (const [, pairs] of byConstructor) {
    for (let i = 0; i < pairs.length; i++) {
      for (let j = i + 1; j < pairs.length; j++) {
        const a = pairs[i]!
        const b = pairs[j]!
        const overlap = a.years.some(
          (y) => b.years.includes(y) && (!era || (y >= era.from && y <= era.to)),
        )
        if (!overlap) continue
        const [idA, idB] = [a.driverId, b.driverId].sort()
        const edgeId = `teammate:${idA.slice('driver:'.length)}:${idB.slice('driver:'.length)}`
        if (seen.has(edgeId)) continue
        seen.add(edgeId)
        edges.push({
          id: edgeId,
          source: idA,
          target: idB,
          directed: false,
          relation: 'teammate',
        })
      }
    }
  }
  return edges
}

export interface Formula1FilterOptions {
  drivers: boolean
  constructors: boolean
  became: boolean
  teammates: boolean
  era: Formula1EraId
}

export function filterFormula1Graph(
  full: PoincareGraphInput,
  opts: Formula1FilterOptions,
): PoincareGraphInput {
  const era = eraBounds(opts.era)
  const nodes = full.nodes.filter((n) => {
    const t = nodeType(n)
    if (t === 'driver' && !opts.drivers) return false
    if (t === 'constructor' && !opts.constructors) return false
    const yf = n.metadata?.yearFrom as number | undefined
    const yt = n.metadata?.yearTo as number | undefined
    return yearsOverlap(yf, yt, era)
  })

  const allowed = new Set(nodes.map((n) => n.id))
  const keptDriverIds = new Set(
    nodes.filter((n) => nodeType(n) === 'driver').map((n) => n.id),
  )

  let edges = full.edges.filter((e) => {
    if (e.relation === 'drove_for') {
      if (!opts.constructors) return false
      if (!allowed.has(e.source) || !allowed.has(e.target)) return false
      const years = (e.metadata as { years?: number[] })?.years
      return edgeYearsIntersect(years, era)
    }
    if (e.relation === 'became') {
      if (!opts.became) return false
      if (!allowed.has(e.source) || !allowed.has(e.target)) return false
      const year = (e.metadata as { year?: number })?.year
      if (era && year != null && (year < era.from || year > era.to)) return false
      return true
    }
    return false
  })

  if (opts.teammates && opts.drivers) {
    edges = [...edges, ...synthesizeTeammateEdges(full, keptDriverIds, era)]
  }

  return { nodes, edges }
}

export const FORMULA1_FILTER_HINT =
  'Adjust entity types, layers, or era to show at least two nodes with one or more edges.'