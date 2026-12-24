import type { PoincareGraphInput } from '@digitilius/poincare'

export type AiModelsWeightFilter = 'all' | 'open' | 'proprietary'

export interface AiModelsFilterOptions {
  weight: AiModelsWeightFilter
  reasoning: boolean
  vision: boolean
  audio: boolean
  video: boolean
  context1m: boolean
}

export const AI_MODELS_CAPABILITY_LAYERS = [
  { key: 'reasoning' as const, hubId: 'capability:reasoning', label: 'Reasoning' },
  { key: 'vision' as const, hubId: 'capability:vision', label: 'Vision' },
  { key: 'audio' as const, hubId: 'capability:audio', label: 'Audio' },
  { key: 'video' as const, hubId: 'capability:video', label: 'Video' },
  { key: 'context1m' as const, hubId: 'capability:context-1m', label: '1M+ Context' },
]

export const AI_MODELS_VISION_FOCUS = 'capability:vision'
export const AI_MODELS_DEFAULT_FOCUS = 'provider:anthropic'

export const AI_MODELS_FILTER_HINT =
  'Adjust weight or capability layers so at least two nodes remain connected by edges.'

export const AI_MODELS_ALL_CAPABILITIES_OFF_HINT =
  'All capability layers are off — cross-provider bridges are hidden. Showing the largest provider cluster; turn a capability layer on to explore across providers.'

export const AI_MODELS_NO_CAPABILITY_LAYER_HINT =
  'Keep at least one capability layer enabled so providers stay connected across the disk.'

export function capabilityLayerOn(opts: AiModelsFilterOptions, hubId: string): boolean {
  const row = AI_MODELS_CAPABILITY_LAYERS.find((l) => l.hubId === hubId)
  if (!row) return true
  return opts[row.key]
}

export function allCapabilityLayersOff(opts: AiModelsFilterOptions): boolean {
  return AI_MODELS_CAPABILITY_LAYERS.every((l) => !opts[l.key])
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

export function weakComponentCount(graph: PoincareGraphInput): number {
  const ids = new Set(graph.nodes.map((n) => n.id))
  const adj = new Map<string, string[]>()
  for (const id of ids) adj.set(id, [])
  for (const e of graph.edges) {
    if (!ids.has(e.source) || !ids.has(e.target)) continue
    adj.get(e.source)!.push(e.target)
    adj.get(e.target)!.push(e.source)
  }
  let components = 0
  const seen = new Set<string>()
  for (const start of ids) {
    if (seen.has(start)) continue
    components++
    const stack = [start]
    while (stack.length) {
      const u = stack.pop()!
      if (seen.has(u)) continue
      seen.add(u)
      for (const v of adj.get(u) ?? []) {
        if (!seen.has(v)) stack.push(v)
      }
    }
  }
  return components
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

export function restrictToComponent(graph: PoincareGraphInput, component: Set<string>): PoincareGraphInput {
  const nodes = graph.nodes.filter((n) => component.has(n.id))
  const edges = graph.edges.filter((e) => component.has(e.source) && component.has(e.target))
  return { nodes, edges }
}

export function pickAiModelsFocus(graph: PoincareGraphInput, currentFocusId?: string): string {
  const ids = new Set(graph.nodes.map((n) => n.id))
  const ifConnected = (id: string | undefined): string | null => {
    if (!id || !ids.has(id)) return null
    return nodeDegreeInGraph(graph, id) > 0 ? id : null
  }

  const keepCurrent = ifConnected(currentFocusId)
  if (keepCurrent) return keepCurrent

  const anthropic = ifConnected(AI_MODELS_DEFAULT_FOCUS)
  if (anthropic) return anthropic

  const visionFocus = ifConnected(AI_MODELS_VISION_FOCUS)
  if (visionFocus) return visionFocus

  const component = largestWeakComponentIds(graph)
  let bestId =
    graph.nodes.find((n) => component.has(n.id))?.id ?? graph.nodes[0]?.id ?? AI_MODELS_DEFAULT_FOCUS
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

export interface AiModelsFilterResult {
  graph: PoincareGraphInput
  /** When set, demo shell should show this in status (not an error). */
  statusNote?: string
  /** False when remount should be skipped (empty / invalid slice). */
  canRemount: boolean
  hint?: string
}

export function filterAiModelsGraph(
  full: PoincareGraphInput,
  opts: AiModelsFilterOptions,
): AiModelsFilterResult {
  const activeHubs = new Set(
    AI_MODELS_CAPABILITY_LAYERS.filter((l) => opts[l.key]).map((l) => l.hubId),
  )

  const models = full.nodes.filter((n) => {
    if (nodeType(n) !== 'model') return false
    const open = Boolean((n.metadata as { isOpenWeight?: boolean })?.isOpenWeight)
    if (opts.weight === 'open' && !open) return false
    if (opts.weight === 'proprietary' && open) return false
    return true
  })
  const modelIds = new Set(models.map((n) => n.id))

  let edges = full.edges.filter((e) => {
    if (e.relation === 'offered_by') {
      const modelEnd = modelIds.has(e.source) ? e.source : modelIds.has(e.target) ? e.target : null
      return modelEnd != null
    }
    if (e.relation === 'has_capability') {
      const hub = activeHubs.has(e.target) ? e.target : activeHubs.has(e.source) ? e.source : null
      if (!hub) return false
      const modelEnd = hub === e.target ? e.source : e.target
      return modelIds.has(modelEnd)
    }
    return false
  })

  const capabilityIds = new Set<string>()
  for (const e of edges) {
    if (e.relation !== 'has_capability') continue
    if (activeHubs.has(e.target)) capabilityIds.add(e.target)
    if (activeHubs.has(e.source)) capabilityIds.add(e.source)
  }

  const providerIds = new Set<string>()
  for (const e of edges) {
    if (e.relation !== 'offered_by') continue
    if (e.source.startsWith('provider:')) providerIds.add(e.source)
    if (e.target.startsWith('provider:')) providerIds.add(e.target)
  }

  let nodes = full.nodes.filter((n) => {
    const t = nodeType(n)
    if (t === 'model') return modelIds.has(n.id)
    if (t === 'capability') return capabilityIds.has(n.id)
    if (t === 'provider') return providerIds.has(n.id)
    return false
  })

  edges = edges.filter((e) => {
    const ids = new Set(nodes.map((n) => n.id))
    return ids.has(e.source) && ids.has(e.target)
  })

  const pruneIsolated = () => {
    const deg = new Map<string, number>()
    for (const n of nodes) deg.set(n.id, 0)
    for (const e of edges) {
      deg.set(e.source, (deg.get(e.source) ?? 0) + 1)
      deg.set(e.target, (deg.get(e.target) ?? 0) + 1)
    }
    const live = new Set([...deg.entries()].filter(([, d]) => d > 0).map(([id]) => id))
    nodes = nodes.filter((n) => live.has(n.id))
    edges = edges.filter((e) => live.has(e.source) && live.has(e.target))
  }
  pruneIsolated()

  let graph: PoincareGraphInput = { nodes, edges }

  let statusNote: string | undefined
  if (allCapabilityLayersOff(opts)) {
    const components = weakComponentCount(graph)
    if (components > 1) {
      const largest = largestWeakComponentIds(graph)
      graph = restrictToComponent(graph, largest)
      statusNote = AI_MODELS_ALL_CAPABILITIES_OFF_HINT
    }
  }

  if (graph.nodes.length < 2 || graph.edges.length === 0) {
    return { graph, canRemount: false, hint: AI_MODELS_FILTER_HINT }
  }

  for (const n of graph.nodes) {
    if (nodeDegreeInGraph(graph, n.id) === 0) {
      return { graph, canRemount: false, hint: AI_MODELS_FILTER_HINT }
    }
  }

  return { graph, canRemount: true, statusNote }
}