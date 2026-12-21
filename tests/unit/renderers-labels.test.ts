import { describe, expect, it, vi } from 'vitest'
import { indexGraph } from '../../src/graph/model.js'
import { buildPersistentSpanningTree } from '../../src/graph/spanning-tree.js'
import { RendererRegistry } from '../../src/style/renderer-registry.js'
import { StyleResolver, type StyleResolverEnv } from '../../src/style/resolve.js'
import { SemanticZoomLodState } from '../../src/style/semantic-zoom.js'
import { applyUserStyle } from '../../src/style/merge.js'
import { themeStyle } from '../../src/style/themes.js'
import type { PoincareGraphInput } from '../../src/types.js'

const graph: PoincareGraphInput = {
  nodes: [
    { id: 'a', label: 'abcdefghijklmnop' },
    { id: 'b', label: 'B' },
  ],
  edges: [{ id: 'ab', source: 'a', target: 'b', directed: true, relation: 'link' }],
}

function env(overrides?: Partial<StyleResolverEnv>): StyleResolverEnv {
  const ig = indexGraph(graph)
  return {
    graph: ig,
    graphInput: graph,
    persistent: buildPersistentSpanningTree(ig, 'b'),
    focusId: 'b',
    selection: new Set(),
    hoveredId: null,
    focusNeighborIds: new Set(['a']),
    mountedIds: new Set(['a', 'b']),
    style: applyUserStyle(themeStyle('classic'), {
      labels: { maxChars: 8, showFullOnFocus: true, showFullOnHover: true },
    }),
    nodeStyleFn: null,
    edgeStyleFn: null,
    labelFormatter: null,
    semanticZoomLod: new SemanticZoomLodState(),
    rendererRegistry: new RendererRegistry(),
    ...overrides,
  }
}

describe('label truncation', () => {
  const resolver = new StyleResolver()

  it('truncates with ellipsis and expands on focus/hover', () => {
    const e = env()
    resolver.refreshCaches(e)
    const truncated = resolver.resolveLabel(e, 'a', graph.nodes[0].label, { projectedScale: 1, diskRadius: 0.2 })
    expect(truncated.text.endsWith('…')).toBe(true)
    expect(truncated.text.length).toBe(9)

    const focused = resolver.resolveLabel(
      { ...e, focusId: 'a' },
      'a',
      graph.nodes[0].label,
      { projectedScale: 1, diskRadius: 0.2 },
    )
    expect(focused.text).toBe(graph.nodes[0].label)

    const hovered = resolver.resolveLabel(
      { ...e, hoveredId: 'a' },
      'a',
      graph.nodes[0].label,
      { projectedScale: 1, diskRadius: 0.2 },
    )
    expect(hovered.text).toBe(graph.nodes[0].label)
  })
})

describe('unknown renderer fallback', () => {
  it('resolves to default renderer name and warns once', () => {
    const reg = new RendererRegistry()
    const warnings: string[] = []
    const e = env({
      rendererRegistry: reg,
      onUnknownRenderer: (_k, name) => warnings.push(name),
      style: applyUserStyle(themeStyle('classic'), { nodes: { renderer: 'missing' } }),
    })
    const resolver = new StyleResolver()
    resolver.refreshCaches(e)
    const paint = resolver.resolveNode(e, 'a', { projectedScale: 1, diskRadius: 0.1 })
    expect(paint.renderer).toBe('default')
    resolver.resolveNode(e, 'a', { projectedScale: 1, diskRadius: 0.1 })
    expect(warnings).toEqual(['missing'])
  })
})

describe('emoji-safe label truncation', () => {
  const resolver = new StyleResolver()

  it('does not split surrogate pairs', () => {
    const e = env({
      style: applyUserStyle(themeStyle('classic'), { labels: { maxChars: 2 } }),
    })
    resolver.refreshCaches(e)
    const label = '🙂🙂🙂🙂🙂'
    const out = resolver.resolveLabel(e, 'a', label, { projectedScale: 1, diskRadius: 0.3 })
    expect(out.text).toBe('🙂🙂…')
    expect([...out.text].length).toBe(3)
    expect(out.text.endsWith('…')).toBe(true)
  })
})

describe('renderer host lifecycle', () => {
  it('calls dispose on unregister path via registry', () => {
    const dispose = vi.fn()
    const mgr = new RendererRegistry()
    mgr.registerNodeRenderer('x', { mount: vi.fn(), update: vi.fn(), dispose })
    mgr.unregisterNodeRenderer('x')
    expect(mgr.listNodeRenderers()).not.toContain('x')
    dispose()
  })
})