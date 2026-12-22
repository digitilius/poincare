import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  bareWikidataQidLabels,
  reachableFrom,
  weaklyConnectedComponents,
  type SimpleGraph,
} from '../../src/lib/graph-dataset-validate'

const dataDir = resolve(import.meta.dirname, '../../public/data')

function loadGraph(name: string): SimpleGraph {
  return JSON.parse(readFileSync(resolve(dataDir, name), 'utf8')) as SimpleGraph
}

describe('committed gallery datasets', () => {
  it('tree-of-life is one tree rooted at ott:life', () => {
    const g = loadGraph('tree-of-life.graph.json')
    const root = 'ott:life'
    expect(weaklyConnectedComponents(g)).toBe(1)
    expect(g.nodes.length).toBeGreaterThanOrEqual(800)
    expect(g.nodes.length).toBeLessThanOrEqual(2000)
    expect(g.edges.length).toBe(g.nodes.length - 1)
    const reached = reachableFrom(g, root)
    expect(reached.size).toBe(g.nodes.length)
    expect(g.nodes.every((n) => reached.has(n.id))).toBe(true)
  })

  it('movie-universe has human labels and one connected component', () => {
    const g = loadGraph('movie-universe.graph.json')
    expect(bareWikidataQidLabels(g)).toEqual([])
    expect(weaklyConnectedComponents(g)).toBe(1)
    const movies = g.nodes.filter((n) => n.metadata?.type === 'movie')
    expect(movies.length).toBeGreaterThanOrEqual(60)
    expect(movies.length).toBeLessThanOrEqual(130)
  })
})