import { describe, expect, it } from 'vitest'
import { PoincareError } from '../../src/errors.js'
import { isHiddenHub } from '../../src/graph/mount.js'

describe('error codes', () => {
  it('FOCUS_HIDDEN_HUB via isHiddenHub', () => {
    const graph = {
      nodes: [
        { id: 'a', label: 'a' },
        { id: 'hub', label: 'hub' },
      ],
      edges: [{ id: 'e', source: 'a', target: 'hub', directed: true, relation: 'r' }],
    }
    const mount = { hubPolicy: { isHub: ({ node }: { node: { id: string } }) => node.id === 'hub' } }
    expect(isHiddenHub(graph, 'hub', 'hide', mount)).toBe(true)
  })

  it('DESTROYED error shape', () => {
    const e = new PoincareError('DESTROYED')
    expect(e.code).toBe('DESTROYED')
    expect(e.name).toBe('PoincareError')
  })
})