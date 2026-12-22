import { describe, expect, it } from 'vitest'
import { validateGraph } from '@digitilius/poincare'
import {
  formatGraphValidationError,
  parseAndValidateGraph,
  parseGraphText,
  validateUploadedGraph,
} from '../../src/lib/validate-upload'

const validPoincare = {
  nodes: [
    { id: 'a', label: 'Alpha' },
    { id: 'b', label: 'Beta' },
  ],
  edges: [{ id: 'ab', source: 'a', target: 'b', directed: true, relation: 'links' }],
}

describe('validate-upload', () => {
  it('accepts valid Poincaré-shaped JSON', () => {
    const result = parseAndValidateGraph(JSON.stringify(validPoincare), 'a')
    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.graph.nodes).toHaveLength(2)
      expect(() => validateGraph(result.graph, 'a')).not.toThrow()
    }
  })

  it('rejects invalid JSON syntax with a readable message', () => {
    const result = parseGraphText('{ nodes: ')
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.error.toLowerCase()).toContain('json')
    }
  })

  it('rejects graphs missing nodes or edges', () => {
    expect(parseGraphText('{}').ok).toBe(false)
    expect(parseGraphText(JSON.stringify({ nodes: [] })).ok).toBe(false)
    if (!parseGraphText(JSON.stringify({ nodes: [] })).ok) {
      expect(parseGraphText(JSON.stringify({ nodes: [] }))).toMatchObject({
        ok: false,
      })
    }
    const noEdges = parseGraphText(JSON.stringify({ nodes: validPoincare.nodes }))
    expect(noEdges.ok).toBe(false)
  })

  it('converts Spike-3 vertices/edges shape', () => {
    const spike = {
      vertices: [
        { id: 'org.example.A', label: 'A' },
        { id: 'org.example.B', label: 'B' },
      ],
      edges: [
        {
          id: 'e1',
          from: 'org.example.A',
          to: 'org.example.B',
          kind: 'calls',
          directed: true,
        },
      ],
    }
    const parsed = parseGraphText(JSON.stringify(spike))
    expect(parsed.ok).toBe(true)
    if (parsed.ok) {
      expect(parsed.graph.nodes[0]?.id).toBe('org.example.A')
      expect(parsed.graph.edges[0]?.source).toBe('org.example.A')
      expect(parsed.graph.edges[0]?.relation).toBe('calls')
    }
    const validated = validateUploadedGraph(parsed.ok ? parsed.graph : validPoincare)
    expect(validated.ok).toBe(true)
  })

  it('formats validateGraph errors', () => {
    const bad = validateUploadedGraph({ nodes: [], edges: [] })
    expect(bad.ok).toBe(false)
    if (!bad.ok) {
      expect(bad.error).toContain('PoincareGraphError')
      expect(bad.error).toContain('EMPTY_GRAPH')
    }
    const formatted = formatGraphValidationError(new SyntaxError('Unexpected token'))
    expect(formatted).toContain('Invalid JSON syntax')
  })
})