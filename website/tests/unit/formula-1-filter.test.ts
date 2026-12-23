import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import type { PoincareGraphInput } from '@digitilius/poincare'
import {
  filterFormula1Graph,
  pickFormula1Focus,
  synthesizeTeammateEdges,
} from '../../src/lib/formula-1-filter'

const graph = JSON.parse(
  readFileSync(resolve(import.meta.dirname, '../../public/data/formula-1.graph.json'), 'utf8'),
) as PoincareGraphInput

describe('formula-1-filter', () => {
  it('synthesizes teammate edges from full drove_for when constructors are hidden', () => {
    const keptDrivers = new Set(
      graph.nodes.filter((n) => n.metadata?.type === 'driver').map((n) => n.id),
    )
    const teammates = synthesizeTeammateEdges(graph, keptDrivers, null)
    expect(teammates.length).toBeGreaterThan(0)

    const filtered = filterFormula1Graph(graph, {
      drivers: true,
      constructors: false,
      became: false,
      teammates: true,
      era: 'all',
    })
    const teammateOnly = filtered.edges.filter((e) => e.relation === 'teammate')
    expect(teammateOnly.length).toBeGreaterThan(0)
    expect(filtered.edges.some((e) => e.relation === 'drove_for')).toBe(false)
    expect(filtered.nodes.length).toBeGreaterThanOrEqual(2)
  })

  it('pickFormula1Focus prefers largest component when drivers are off', () => {
    const filtered = filterFormula1Graph(graph, {
      drivers: false,
      constructors: true,
      became: true,
      teammates: false,
      era: 'all',
    })
    const focus = pickFormula1Focus(filtered, 'constructor:ags')
    expect(focus.startsWith('constructor:')).toBe(true)
    const degree = filtered.edges.filter((e) => e.source === focus || e.target === focus).length
    expect(degree).toBeGreaterThan(0)
    expect(focus).not.toBe('constructor:ags')
  })
})