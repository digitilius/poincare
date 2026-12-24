import type { InternalGraph } from '../graph/model.js'
import { nodesLayerSelector } from '../instance/svg-ids.js'
import { GraphNodeIndex } from './node-index.js'

export const RENDERED_CENTER_THRESHOLD = 0.05
const MIN_SHOWN_DISK_PX = 2

export type NavMechanism = 'c-goto' | 'c-rebuild' | 'c-fallback'

export function graphIdOfNode(n: unknown): string | null {
  if (!n || typeof n !== 'object') return null
  const d = (n as { data?: { data?: { graphId?: string }; name?: string } }).data || {}
  return (d.data && d.data.graphId) || d.name || null
}

export function centerGraphId(ht: {
  unitdisk?: { cache?: { centerNode?: unknown } }
  state?: { transformation?: { cache?: { centerNode?: unknown } } }
}): string | null {
  const n = ht?.unitdisk?.cache?.centerNode ?? ht?.state?.transformation?.cache?.centerNode
  return graphIdOfNode(n)
}

function labelPrefix(role: string): string {
  if (role === 'incoming') return '← '
  if (role === 'outgoing') return '→ '
  if (role === 'both') return '↔ '
  return ''
}

function neighborRoleMap(graph: InternalGraph, focusId: string): Map<string, string> {
  const incoming = new Set<string>()
  const outgoing = new Set<string>()
  for (const e of graph.edges) {
    if (!e.directed) continue
    if (e.source === focusId) outgoing.add(e.target)
    if (e.target === focusId) incoming.add(e.source)
  }
  const roles = new Map<string, string>()
  for (const id of incoming) roles.set(id, outgoing.has(id) ? 'both' : 'incoming')
  for (const id of outgoing) {
    if (!roles.has(id)) roles.set(id, 'outgoing')
  }
  return roles
}

export function applyFocusSemantics(
  ht: { data?: { each: (fn: (n: unknown) => void) => void }; update?: { data?: () => void } },
  graph: InternalGraph,
  focusId: string,
): void {
  const roles = neighborRoleMap(graph, focusId)
  if (!ht.data) return
  ht.data.each((n: unknown) => {
    const id = graphIdOfNode(n)
    if (!id) return
    const role = id === focusId ? 'focus' : (roles.get(id) ?? 'other')
    const short = graph.nodeById.get(id)?.label || id
    const label = role === 'focus' || role === 'other' ? short : labelPrefix(role) + short
    const node = n as { precalc: { label: string }; data: { data?: Record<string, unknown> } }
    node.precalc.label = label
    const d = node.data || {}
    if (!d.data) d.data = {}
    d.data.neighborRole = role === 'other' ? undefined : role
    d.data.graphId = id
  })
  ht.update?.data?.()
}

export function directNeighborIds(graph: InternalGraph, focusId: string): string[] {
  const s = new Set<string>()
  for (const e of graph.edges) {
    if (e.source === focusId && e.target === focusId) continue
    if (!e.directed) {
      if (e.source === focusId) s.add(e.target)
      if (e.target === focusId) s.add(e.source)
      continue
    }
    if (e.source === focusId) s.add(e.target)
    if (e.target === focusId) s.add(e.source)
  }
  return [...s].sort()
}

export async function waitHypertreeIdle(
  ht: { isAnimationRunning?: () => boolean; stopAnimation?: () => void },
  timeoutMs = 12_000,
): Promise<void> {
  const t0 = performance.now()
  while (ht.isAnimationRunning?.()) {
    if (performance.now() - t0 > timeoutMs) {
      ht.stopAnimation?.()
      break
    }
    await new Promise((r) => requestAnimationFrame(r))
  }
  ht.stopAnimation?.()
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
}

let lastCircleResolveMethod: 'datum' | 'mergeId' | 'mergeIndex' | 'labelProximity' | null = null

export function takeCircleResolveMethod() {
  const m = lastCircleResolveMethod
  lastCircleResolveMethod = null
  return m
}

export function nodeCircleForGraphId(
  svg: SVGSVGElement,
  index: GraphNodeIndex,
  targetGraphId: string,
  instanceId?: string,
): SVGCircleElement | null {
  lastCircleResolveMethod = null
  const n = index.get(targetGraphId)
  if (!n) return null
  const nodeSel = instanceId ? `${nodesLayerSelector(instanceId)} circle` : '#nodes circle'
  const circles = [...svg.querySelectorAll(nodeSel)] as SVGCircleElement[]
  if (!circles.length) return null
  const byDatum = circles.find((c) => {
    const datum = (c as unknown as { __data__?: unknown }).__data__
    return datum === n || graphIdOfNode(datum) === targetGraphId
  })
  if (byDatum) {
    lastCircleResolveMethod = 'datum'
    return byDatum
  }
  const mergeId = (n as { mergeId?: number }).mergeId
  if (typeof mergeId === 'number' && mergeId >= 1 && mergeId <= circles.length) {
    lastCircleResolveMethod = 'mergeIndex'
    return circles[mergeId - 1]!
  }
  const label = (n as { precalc?: { label?: string } }).precalc?.label
  if (!label) return null
  const labelEl = [...svg.querySelectorAll('text.caption')].find((t) => t.textContent === label)
  if (!labelEl) return null
  const lb = labelEl.getBoundingClientRect()
  const lcx = lb.x + lb.width / 2
  const lcy = lb.y + lb.height / 2
  let best: SVGCircleElement | null = null
  let bestD = Infinity
  for (const c of circles) {
    const b = c.getBoundingClientRect()
    const d = Math.hypot(b.x + b.width / 2 - lcx, b.y + b.height / 2 - lcy)
    if (d < bestD) {
      bestD = d
      best = c
    }
  }
  if (best) lastCircleResolveMethod = 'labelProximity'
  return best
}

export async function settleRenderedLayout(
  treeRoot: HTMLElement,
  ht: { update?: { transformation?: () => void }; unitdisk?: { frame?: () => void }; isAnimationRunning?: () => boolean; stopAnimation?: () => void },
  _index: GraphNodeIndex,
  _targetGraphId: string,
  rounds = 2,
): Promise<void> {
  for (let i = 0; i < rounds; i++) {
    ht.update?.transformation?.()
    ht.unitdisk?.frame?.()
    await waitHypertreeIdle(ht)
    await new Promise((r) => setTimeout(r, 80))
  }
  void treeRoot
}

export function renderedCenterDistance(
  _ht: unknown,
  treeRoot: HTMLElement | null,
  index: GraphNodeIndex,
  targetGraphId: string,
  instanceId?: string,
): number | null {
  if (!treeRoot) return null
  const svg = treeRoot.querySelector('svg')
  if (!svg) return null
  const circle = nodeCircleForGraphId(svg as SVGSVGElement, index, targetGraphId, instanceId)
  takeCircleResolveMethod()
  if (!circle) return null
  const svgRect = svg.getBoundingClientRect()
  const cx = svgRect.x + svgRect.width / 2
  const cy = svgRect.y + svgRect.height / 2
  const b = circle.getBoundingClientRect()
  const norm = Math.min(svgRect.width, svgRect.height) || 1
  return Math.hypot(b.x + b.width / 2 - cx, b.y + b.height / 2 - cy) / norm
}

export function isCaptionVisible(treeRoot: HTMLElement, index: GraphNodeIndex, graphId: string): boolean {
  const svg = treeRoot.querySelector('svg')
  if (!svg) return false
  const n = index.get(graphId)
  const label = (n as { precalc?: { label?: string } } | null)?.precalc?.label
  if (!label) return false
  return [...svg.querySelectorAll('text.caption')].some((t) => t.textContent === label)
}

export function nodeDiskDiameterPx(
  treeRoot: HTMLElement,
  index: GraphNodeIndex,
  graphId: string,
  instanceId?: string,
): number | null {
  const svg = treeRoot.querySelector('svg')
  if (!svg) return null
  const circle = nodeCircleForGraphId(svg as SVGSVGElement, index, graphId, instanceId)
  takeCircleResolveMethod()
  if (!circle) return null
  const b = circle.getBoundingClientRect()
  return Math.min(b.width, b.height)
}

export function isNodeDiskVisible(
  treeRoot: HTMLElement,
  index: GraphNodeIndex,
  graphId: string,
  instanceId?: string,
): boolean {
  const d = nodeDiskDiameterPx(treeRoot, index, graphId, instanceId)
  return d !== null && d >= MIN_SHOWN_DISK_PX
}

export function isNeighborShownInView(
  treeParent: HTMLElement,
  index: GraphNodeIndex,
  neighborId: string,
  instanceId?: string,
): boolean {
  return (
    isCaptionVisible(treeParent, index, neighborId) ||
    isNodeDiskVisible(treeParent, index, neighborId, instanceId)
  )
}