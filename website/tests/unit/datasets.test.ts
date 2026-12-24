import { readFileSync, statSync } from 'node:fs'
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

  it('formula-1 meets F1DB slice assertions', () => {
    const g = loadGraph('formula-1.graph.json')
    const meta = JSON.parse(
      readFileSync(resolve(dataDir, 'formula-1.meta.json'), 'utf8'),
    ) as Record<string, unknown>
    const bytes = statSync(resolve(dataDir, 'formula-1.graph.json')).size
    expect(bytes).toBeLessThan(400_000)
    expect(weaklyConnectedComponents(g)).toBe(1)
    expect(g.nodes.length).toBeGreaterThanOrEqual(350)
    expect(g.nodes.length).toBeLessThanOrEqual(900)
    expect(g.nodes.some((n) => n.id === 'driver:fernando-alonso')).toBe(true)
    const alonso = g.nodes.find((n) => n.id === 'driver:fernando-alonso')
    expect(alonso?.label).toBe('Fernando Alonso')
    const hamilton = g.nodes.find((n) => n.id === 'driver:lewis-hamilton')
    expect(hamilton?.label).toBe('Lewis Hamilton')
    const ferrari = g.nodes.find((n) => n.id === 'constructor:ferrari')
    expect(ferrari?.label).toBe('Ferrari')
    expect(g.nodes.every((n) => n.label.trim().length > 0)).toBe(true)
    expect(meta.synthetic).toBe(false)
    expect(meta.license).toMatchObject({ id: 'CC-BY-4.0' })

    const edges = g.edges as Array<{
      source: string
      target: string
      relation?: string
      directed?: boolean
    }>
    const became = edges.filter((e) => e.relation === 'became' && e.directed)
    const adj = new Map<string, string[]>()
    for (const e of became) {
      if (!adj.has(e.source)) adj.set(e.source, [])
      adj.get(e.source)!.push(e.target)
    }
    function hasPath(from: string, to: string): boolean {
      const stack = [from]
      const seen = new Set<string>()
      while (stack.length) {
        const u = stack.pop()!
        if (u === to) return true
        if (seen.has(u)) continue
        seen.add(u)
        for (const v of adj.get(u) ?? []) stack.push(v)
      }
      return false
    }
    const chains: [string, string][] = [
      ['constructor:tyrrell', 'constructor:mercedes'],
      ['constructor:stewart', 'constructor:red-bull'],
      ['constructor:jordan', 'constructor:aston-martin'],
      ['constructor:toleman', 'constructor:alpine'],
      ['constructor:minardi', 'constructor:racing-bulls'],
    ]
    for (const [from, to] of chains) {
      expect(hasPath(from, to)).toBe(true)
    }
  })

  it('ai-models meets OpenRouter slice assertions', () => {
    const g = loadGraph('ai-models.graph.json')
    const meta = JSON.parse(
      readFileSync(resolve(dataDir, 'ai-models.meta.json'), 'utf8'),
    ) as Record<string, unknown>
    const snapBytes = readFileSync(
      resolve(import.meta.dirname, '../../scripts/snapshots/ai-models.catalog.json'),
      'utf8',
    )
    const bytes = statSync(resolve(dataDir, 'ai-models.graph.json')).size
    expect(bytes).toBeLessThan(400_000)
    expect(weaklyConnectedComponents(g)).toBe(1)
    expect(g.nodes.length).toBeGreaterThanOrEqual(250)
    expect(g.nodes.length).toBeLessThanOrEqual(380)
    expect(g.nodes.every((n) => n.label.trim().length > 0)).toBe(true)
    expect(meta.synthetic).toBe(false)
    expect(meta.license).toMatchObject({ id: 'Facts' })
    expect(meta.snapshotSha256).toBeTruthy()

    const jsonNoDesc = (obj: unknown): boolean => {
      if (obj && typeof obj === 'object') {
        if (!Array.isArray(obj) && 'description' in (obj as object)) return false
        for (const v of Object.values(obj as object)) {
          if (!jsonNoDesc(v)) return false
        }
      }
      return true
    }
    expect(jsonNoDesc(g)).toBe(true)
    expect(jsonNoDesc(meta)).toBe(true)
    expect(jsonNoDesc(JSON.parse(snapBytes))).toBe(true)

    expect(g.nodes.some((n) => n.id === 'provider:openai')).toBe(true)
    expect(g.nodes.some((n) => n.id === 'provider:anthropic')).toBe(true)
    expect(g.nodes.some((n) => n.id === 'provider:meta')).toBe(true)
    expect(g.nodes.some((n) => n.id === 'capability:vision')).toBe(true)
  })
})