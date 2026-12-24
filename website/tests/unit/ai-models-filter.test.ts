import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import type { PoincareGraphInput } from '@digitilius/poincare'
import {
  AI_MODELS_VISION_FOCUS,
  filterAiModelsGraph,
  pickAiModelsFocus,
  weakComponentCount,
} from '../../src/lib/ai-models-filter'

const graph = JSON.parse(
  readFileSync(resolve(import.meta.dirname, '../../public/data/ai-models.graph.json'), 'utf8'),
) as PoincareGraphInput

describe('ai-models-filter', () => {
  it('full graph is one weakly connected component', () => {
    expect(weakComponentCount(graph)).toBe(1)
  })

  it('open-weight-only slice remounts with edges', () => {
    const result = filterAiModelsGraph(graph, {
      weight: 'open',
      reasoning: true,
      vision: true,
      audio: true,
      video: true,
      context1m: true,
    })
    expect(result.canRemount).toBe(true)
    expect(result.graph.nodes.length).toBeGreaterThanOrEqual(2)
    expect(result.graph.edges.length).toBeGreaterThan(0)
    const models = result.graph.nodes.filter((n) => n.metadata?.type === 'model')
    expect(models.length).toBeGreaterThan(0)
    expect(models.every((n) => (n.metadata as { isOpenWeight?: boolean })?.isOpenWeight)).toBe(true)
  })

  it('proprietary-only slice remounts with edges', () => {
    const result = filterAiModelsGraph(graph, {
      weight: 'proprietary',
      reasoning: true,
      vision: true,
      audio: true,
      video: true,
      context1m: true,
    })
    expect(result.canRemount).toBe(true)
    expect(result.graph.edges.length).toBeGreaterThan(0)
    expect(
      result.graph.nodes
        .filter((n) => n.metadata?.type === 'model')
        .every((n) => !(n.metadata as { isOpenWeight?: boolean })?.isOpenWeight),
    ).toBe(true)
  })

  it('all capability layers off yields largest provider cluster only', () => {
    const result = filterAiModelsGraph(graph, {
      weight: 'all',
      reasoning: false,
      vision: false,
      audio: false,
      video: false,
      context1m: false,
    })
    expect(result.canRemount).toBe(true)
    expect(weakComponentCount(result.graph)).toBe(1)
    expect(result.graph.nodes.length).toBeGreaterThanOrEqual(2)
    expect(result.graph.edges.length).toBeGreaterThan(0)
    expect(result.statusNote).toBeTruthy()
    expect(result.graph.nodes.some((n) => n.id.startsWith('provider:'))).toBe(true)
  })

  it('vision off with focus fallback never strands a singleton', () => {
    const result = filterAiModelsGraph(graph, {
      weight: 'all',
      reasoning: true,
      vision: false,
      audio: true,
      video: true,
      context1m: true,
    })
    expect(result.canRemount).toBe(true)
    const focus = pickAiModelsFocus(result.graph, AI_MODELS_VISION_FOCUS)
    const degree = result.graph.edges.filter((e) => e.source === focus || e.target === focus).length
    expect(degree).toBeGreaterThan(0)
    expect(focus).not.toBe(AI_MODELS_VISION_FOCUS)
  })

  it('never returns an empty graph for default layers', () => {
    const result = filterAiModelsGraph(graph, {
      weight: 'all',
      reasoning: true,
      vision: true,
      audio: true,
      video: true,
      context1m: true,
    })
    expect(result.canRemount).toBe(true)
    expect(result.graph.nodes.length).toBe(graph.nodes.length)
  })
})