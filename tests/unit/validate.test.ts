import { describe, expect, it } from 'vitest'
import { validateGraph, PoincareGraphError } from '@digitilius/poincare'
import { buildPersistentSpanningTree } from '../../src/graph/spanning-tree.js'
import { indexGraph } from '../../src/graph/model.js'
import { buildMountGraph } from '../../src/graph/mount.js'

describe('validateGraph', () => {
  it('rejects duplicate node ids', () => {
    expect(() =>
      validateGraph({
        nodes: [
          { id: 'a', label: 'A' },
          { id: 'a', label: 'A2' },
        ],
        edges: [],
      }),
    ).toThrow(PoincareGraphError)
  })

  it('keeps cycles in spanning tree with BFS parent edges', () => {
    const g = indexGraph({
      nodes: [
        { id: 'a', label: 'a' },
        { id: 'b', label: 'b' },
        { id: 'c', label: 'c' },
      ],
      edges: [
        { id: 'e1', source: 'a', target: 'b', directed: true, relation: 'r' },
        { id: 'e2', source: 'b', target: 'c', directed: true, relation: 'r' },
        { id: 'e3', source: 'c', target: 'a', directed: true, relation: 'r' },
      ],
    })
    const st = buildPersistentSpanningTree(g, 'a')
    expect(st.treeEdgeIds.size).toBe(2)
    expect(st.treeEdgeIds.size).toBeLessThan(3)
  })

  it('default hub policy hides nothing', () => {
    const input = {
      nodes: Array.from({ length: 5 }, (_, i) => ({ id: `n${i}`, label: `N${i}` })),
      edges: Array.from({ length: 4 }, (_, i) => ({
        id: `e${i}`,
        source: `n${i}`,
        target: `n${i + 1}`,
        directed: false,
        relation: 'link',
      })),
    }
    const mount = buildMountGraph(input, 'n0', 'show')
    expect(mount.mountGraph.nodes.length).toBe(5)
  })
})