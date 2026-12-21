import type { PoincareGraphInput } from '@digitilius/poincare'

interface LegacyVertex {
  id: string
  label?: string
}

interface LegacyEdge {
  id: string
  from: string
  to: string
  kind: string
  directed: boolean
}

interface LegacyGraph {
  vertices: LegacyVertex[]
  edges: LegacyEdge[]
}

export function convertSpringGraph(raw: LegacyGraph): PoincareGraphInput {
  return {
    nodes: raw.vertices.map((v) => ({
      id: v.id,
      label: v.label ?? v.id.split('.').pop() ?? v.id,
    })),
    edges: raw.edges.map((e) => ({
      id: e.id,
      source: e.from,
      target: e.to,
      directed: e.directed,
      relation: e.kind,
    })),
  }
}