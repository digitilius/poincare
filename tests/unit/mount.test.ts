import { describe, expect, it } from 'vitest'
import { buildMountGraph } from '../../src/graph/mount.js'

describe('buildMountGraph session component', () => {
  const graph = {
    nodes: [
      { id: 'a', label: 'A' },
      { id: 'b', label: 'B' },
      { id: 'c', label: 'C' },
      { id: 'd', label: 'D' },
      { id: 'iso', label: 'Iso' },
      { id: 'x', label: 'X' },
      { id: 'y', label: 'Y' },
    ],
    edges: [
      { id: 'ab', source: 'a', target: 'b', directed: true, relation: 'r' },
      { id: 'bc', source: 'b', target: 'c', directed: true, relation: 'r' },
      { id: 'ba', source: 'b', target: 'a', directed: true, relation: 'r2' },
      { id: 'ad', source: 'a', target: 'd', directed: false, relation: 'p' },
      { id: 'xy', source: 'x', target: 'y', directed: true, relation: 'r' },
    ],
  }

  it('mounts weak component of session root when hubs=show', () => {
    const m = buildMountGraph(graph, 'a', 'show', { sessionRootId: 'a', restrictToSessionComponent: true })
    expect(m.mountGraph.nodes.map((n) => n.id).sort()).toEqual(['a', 'b', 'c', 'd'])
  })
})