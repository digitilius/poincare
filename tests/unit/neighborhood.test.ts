import { describe, expect, it } from 'vitest'
import { buildNeighborhood } from '../../src/graph/neighborhood.js'
import type { PoincareHubPolicy } from '../../src/types.js'

const graph = {
  nodes: [
    { id: 'f', label: 'Focus' },
    { id: 'in', label: 'In' },
    { id: 'out', label: 'Out' },
    { id: 'both', label: 'Both' },
    { id: 'und', label: 'Und' },
    { id: 'hub', label: 'Hub' },
    { id: 'away', label: 'Away' },
  ],
  edges: [
    { id: 'e1', source: 'in', target: 'f', directed: true, relation: 'c' },
    { id: 'e2', source: 'f', target: 'out', directed: true, relation: 'c' },
    { id: 'e3', source: 'both', target: 'f', directed: true, relation: 'c' },
    { id: 'e4', source: 'f', target: 'both', directed: true, relation: 'c' },
    { id: 'e5', source: 'f', target: 'und', directed: false, relation: 'p' },
    { id: 'e6', source: 'f', target: 'hub', directed: true, relation: 'c' },
  ],
}

const hubPolicy: PoincareHubPolicy = { isHub: ({ node }) => node.id === 'hub' }

describe('buildNeighborhood', () => {
  it('assigns roles and hidden hubs', () => {
    const hood = buildNeighborhood(graph, 'f', {
      mountedSet: new Set(['f', 'in', 'out', 'both', 'und']),
      hubsMode: 'hide',
      mount: { hubPolicy },
      visibleInView: (id) => id !== 'out',
    })
    expect(hood.incoming.map((n) => n.id)).toEqual(['in'])
    expect(hood.outgoing.map((n) => n.id)).toEqual(['out'])
    expect(hood.both.map((n) => n.id)).toEqual(['both'])
    expect(hood.undirected.map((n) => n.id)).toEqual(['und'])
    expect(hood.hiddenHubs.map((n) => n.id)).toEqual(['hub'])
    expect(hood.missingFromViewCount).toBe(1)
    expect(hood.missing.some((m) => m.id === 'out' && m.reason === 'too-small')).toBe(true)
    expect(hood.missing.some((m) => m.id === 'away')).toBe(false)
  })

  it('reports not-in-mounted-component for unmounted neighbors', () => {
    const hood = buildNeighborhood(graph, 'f', {
      mountedSet: new Set(['f']),
      hubsMode: 'show',
      visibleInView: () => true,
    })
    expect(hood.missing.find((m) => m.id === 'in')?.reason).toBe('not-in-mounted-component')
  })
})