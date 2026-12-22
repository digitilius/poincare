import { PoincareGraphError, validateGraph, type PoincareGraphInput } from '@digitilius/poincare'
import { convertSpringGraph } from './spring-convert'

export type UploadedGraphResult =
  | { ok: true; graph: PoincareGraphInput }
  | { ok: false; error: string }

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}

function isSpikeShape(raw: Record<string, unknown>): boolean {
  return Array.isArray(raw.vertices) && !Array.isArray(raw.nodes)
}

function asString(v: unknown, field: string): string | UploadedGraphResult {
  if (typeof v !== 'string' || !v.trim()) {
    return { ok: false, error: `Each ${field} must be a non-empty string.` }
  }
  return v.trim()
}

function normalizeEdge(
  raw: unknown,
  index: number,
  nodes: Set<string>,
): { ok: true; edge: PoincareGraphInput['edges'][number] } | UploadedGraphResult {
  if (!isRecord(raw)) {
    return { ok: false, error: `Edge at index ${index} must be an object.` }
  }
  const sourceVal = asString(raw.source ?? raw.from, 'edge endpoint')
  const targetVal = asString(raw.target ?? raw.to, 'edge endpoint')
  if (typeof sourceVal !== 'string') return sourceVal
  if (typeof targetVal !== 'string') return targetVal
  if (!nodes.has(sourceVal) || !nodes.has(targetVal)) {
    return {
      ok: false,
      error: `Edge at index ${index} references unknown nodes (${sourceVal} → ${targetVal}).`,
    }
  }
  const idRaw = raw.id
  const id =
    typeof idRaw === 'string' && idRaw.trim()
      ? idRaw.trim()
      : `e-${index}-${sourceVal}-${targetVal}`
  const directed = typeof raw.directed === 'boolean' ? raw.directed : Boolean(raw.directed ?? true)
  const relationRaw = raw.relation ?? raw.kind ?? 'links'
  const relation = typeof relationRaw === 'string' && relationRaw.trim() ? relationRaw.trim() : 'links'
  return { ok: true, edge: { id, source: sourceVal, target: targetVal, directed, relation } }
}

function normalizePoincareShape(raw: Record<string, unknown>): UploadedGraphResult {
  if (!Array.isArray(raw.nodes)) {
    return { ok: false, error: 'Graph JSON must include a "nodes" array (or Spike-3 "vertices").' }
  }
  if (!Array.isArray(raw.edges)) {
    return { ok: false, error: 'Graph JSON must include an "edges" array.' }
  }
  const nodes: PoincareGraphInput['nodes'] = []
  const seen = new Set<string>()
  for (let i = 0; i < raw.nodes.length; i++) {
    const n = raw.nodes[i]
    if (!isRecord(n)) return { ok: false, error: `Node at index ${i} must be an object.` }
    const idVal = asString(n.id, 'node id')
    if (typeof idVal !== 'string') return idVal
    if (seen.has(idVal)) return { ok: false, error: `Duplicate node id in upload: ${idVal}` }
    seen.add(idVal)
    const labelRaw = n.label
    const label =
      typeof labelRaw === 'string' && labelRaw.trim() ? labelRaw.trim() : idVal.split('.').pop() ?? idVal
    const node: PoincareGraphInput['nodes'][number] = { id: idVal, label }
    if (n.metadata !== undefined && isRecord(n.metadata)) node.metadata = n.metadata
    nodes.push(node)
  }
  const nodeIds = new Set(nodes.map((n) => n.id))
  const edges: PoincareGraphInput['edges'] = []
  for (let i = 0; i < raw.edges.length; i++) {
    const e = normalizeEdge(raw.edges[i], i, nodeIds)
    if (!e.ok) return e
    if ('edge' in e) edges.push(e.edge)
  }
  return { ok: true, graph: { nodes, edges } }
}

export function formatGraphValidationError(err: unknown): string {
  if (err instanceof PoincareGraphError) {
    return `${err.name} (${err.code}): ${err.message}`
  }
  if (err instanceof SyntaxError) {
    return `Invalid JSON syntax: ${err.message}`
  }
  if (err instanceof Error) {
    return err.message
  }
  return String(err)
}

export function parseGraphText(text: string): UploadedGraphResult {
  const trimmed = text.trim()
  if (!trimmed) {
    return { ok: false, error: 'Paste or upload graph JSON before applying.' }
  }
  let parsed: unknown
  try {
    parsed = JSON.parse(trimmed)
  } catch (e) {
    return { ok: false, error: formatGraphValidationError(e) }
  }
  if (!isRecord(parsed)) {
    return { ok: false, error: 'Graph JSON must be a single object.' }
  }
  try {
    if (isSpikeShape(parsed)) {
      const graph = convertSpringGraph(
        parsed as unknown as Parameters<typeof convertSpringGraph>[0],
      )
      return { ok: true, graph }
    }
    return normalizePoincareShape(parsed)
  } catch (e) {
    return { ok: false, error: formatGraphValidationError(e) }
  }
}

export function validateUploadedGraph(
  graph: PoincareGraphInput,
  initialFocus?: string,
): UploadedGraphResult {
  try {
    validateGraph(graph, initialFocus)
    return { ok: true, graph }
  } catch (e) {
    return { ok: false, error: formatGraphValidationError(e) }
  }
}

export function parseAndValidateGraph(text: string, initialFocus?: string): UploadedGraphResult {
  const parsed = parseGraphText(text)
  if (!parsed.ok) return parsed
  return validateUploadedGraph(parsed.graph, initialFocus)
}