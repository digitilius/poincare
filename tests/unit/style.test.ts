import { describe, expect, it } from 'vitest'
import { parseImportStyle } from '../../src/style/import-export.js'
import { applyUserStyle, deepMergeStyle, clamp } from '../../src/style/merge.js'
import { StyleResolver, type StyleResolverEnv } from '../../src/style/resolve.js'
import { themeStyle, DEFAULT_THEME } from '../../src/style/themes.js'
import { LIBRARY_DEFAULT_STYLE } from '../../src/style/defaults.js'
import { buildPersistentSpanningTree } from '../../src/graph/spanning-tree.js'
import { indexGraph } from '../../src/graph/model.js'
import type { PoincareGraphInput } from '../../src/types.js'
import { PoincareError } from '../../src/errors.js'
import { StyleManager } from '../../src/style/manager.js'
import { RendererRegistry } from '../../src/style/renderer-registry.js'
import { SemanticZoomLodState } from '../../src/style/semantic-zoom.js'
import { diskRadiusFromCache, graphDistanceUndirected, hyperbolicDistanceFromRadius } from '../../src/style/metrics.js'

const graph: PoincareGraphInput = {
  nodes: [
    { id: 'r', label: 'Root' },
    { id: 'a', label: 'A', metadata: { type: 'svc' } },
    { id: 'b', label: 'B' },
    { id: 'c', label: 'C' },
  ],
  edges: [
    { id: 'ra', source: 'r', target: 'a', directed: true, relation: 'link' },
    { id: 'ab', source: 'a', target: 'b', directed: true, relation: 'calls' },
    { id: 'bc', source: 'b', target: 'c', directed: true, relation: 'link' },
    { id: 'ac', source: 'a', target: 'c', directed: true, relation: 'shortcut' },
  ],
}

describe('style merge & themes', () => {
  it('updateStyle deep-merges nested node keys', () => {
    const mgr = new StyleManager('classic')
    mgr.updateStyle({ nodes: { stroke: '#112233' } })
    mgr.updateStyle({ nodes: { fill: '#445566' } })
    const s = mgr.getResolved()
    expect(s.nodes.fill).toBe('#445566')
    expect(s.nodes.stroke).toBe('#112233')
  })

  it('partial merge keeps omitted keys and null resets to theme default', () => {
    const base = themeStyle('classic')
    const merged = applyUserStyle(base, { nodes: { fill: '#ff0000' } })
    expect(merged.nodes.fill).toBe('#ff0000')
    expect(merged.nodes.stroke).toBe(base.nodes.stroke)

    const reset = applyUserStyle(merged, { nodes: { fill: null } }, base)
    expect(reset.nodes.fill).toBe(base.nodes.fill)
  })

  it('theme classic is default', () => {
    expect(DEFAULT_THEME).toBe('classic')
  })
})

describe('semanticZoom validation', () => {
  it('rejects invalid metric and threshold ordering', () => {
    const mgr = new StyleManager('classic')
    expect(() => mgr.updateStyle({ semanticZoom: { metric: 'bogus' as 'diskRadius' } })).toThrow(PoincareError)
    expect(() =>
      mgr.updateStyle({ semanticZoom: { metric: 'diskRadius', detailedThreshold: 0.8, nearThreshold: 0.2 } }),
    ).toThrow(PoincareError)
    expect(() =>
      mgr.updateStyle({ semanticZoom: { metric: 'screenRadiusPx', detailedThreshold: 10, nearThreshold: 20 } }),
    ).toThrow(PoincareError)
    expect(mgr.getResolved().semanticZoom.enabled).toBe(false)
  })

  it('rejected semanticZoom does not wedge setTheme', () => {
    const mgr = new StyleManager('classic')
    expect(() => mgr.setStyle({ semanticZoom: { hysteresis: -1 } })).toThrow(PoincareError)
    expect(() => mgr.setTheme('dark')).not.toThrow()
    expect(mgr.getTheme()).toBe('dark')
  })
})

describe('style validation entry points', () => {
  it('rejects invalid theme names', () => {
    expect(() => new StyleManager('zzz' as 'classic')).toThrow(PoincareError)
    const mgr = new StyleManager('classic')
    expect(() => mgr.setTheme('invalid' as 'classic')).toThrow(PoincareError)
  })

  it('rejects unsafe colors in setStyle', () => {
    const mgr = new StyleManager('classic')
    expect(() => mgr.setStyle({ nodes: { fill: 'url(https://evil.example/x)' } })).toThrow(PoincareError)
    expect(() => mgr.setStyle({ nodes: { fill: 'url("http://evil.example/x")' } })).toThrow(PoincareError)
    expect(() => mgr.setStyle({ nodes: { fill: 'url( //evil.example/x)' } })).toThrow(PoincareError)
  })

  it('rejected setStyle does not wedge subsequent setTheme', () => {
    const mgr = new StyleManager('classic')
    expect(mgr.getTheme()).toBe('classic')
    expect(() => mgr.setStyle({ nodes: { fill: 'url(//evil)' } })).toThrow(PoincareError)
    expect(() => mgr.setTheme('dark')).not.toThrow()
    expect(mgr.getTheme()).toBe('dark')
  })
})

describe('disk radius from hypertree cache', () => {
  it('reads re/im and yields hyperbolic distance', () => {
    const r = diskRadiusFromCache({ re: 0.3, im: 0.4 })
    expect(r).toBeCloseTo(0.5, 5)
    expect(hyperbolicDistanceFromRadius(r)).toBeGreaterThan(0)
    const resolver = new StyleResolver()
    expect(resolver.hyperbolicFromNode({ cache: { re: 0.3, im: 0.4 } })).toBeGreaterThan(0)
  })
})

describe('style import/export safety', () => {
  it('round-trips JSON export/import', () => {
    const mgr = new StyleManager('minimal')
    const json = mgr.exportStyle()
    const parsed = parseImportStyle(json, 'classic')
    expect(parsed.theme).toBe('minimal')
    expect(parsed.style.nodes.shape).toBe('circle')
  })

  it('rejects prototype pollution and javascript colors', () => {
    expect(() => parseImportStyle('{"version":1,"style":{"__proto__":{"x":1}}}', 'classic')).toThrow(PoincareError)
    expect(() =>
      parseImportStyle('{"version":1,"style":{"nodes":{"fill":"javascript:alert(1)"}}}', 'classic'),
    ).toThrow(PoincareError)
  })

  it('rejects missing version and unknown top-level keys', () => {
    expect(() => parseImportStyle('{"theme":"classic"}', 'classic')).toThrow(
      /Missing or unsupported "version"/,
    )
    expect(() => parseImportStyle('{"version":1,"theme":"classic","extra":true}', 'classic')).toThrow(
      /Unknown top-level key: extra/,
    )
  })

  it('export marks functions omitted', () => {
    const mgr = new StyleManager('classic')
    mgr.setNodeStyle(() => ({ fill: '#000' }))
    const doc = JSON.parse(mgr.exportStyle())
    expect(doc.functionsOmitted).toBe(true)
    expect(JSON.stringify(doc)).not.toMatch(/"function"\s*:/)
  })
})

describe('7-level style resolver', () => {
  const ig = indexGraph(graph)
  const persistent = buildPersistentSpanningTree(ig, 'r')
  const resolver = new StyleResolver()

  const env = (): StyleResolverEnv => ({
    graph: ig,
    graphInput: graph,
    persistent,
    focusId: 'a',
    selection: new Set<string>(['b']),
    hoveredId: null,
    focusNeighborIds: new Set(['b', 'c', 'r']),
    mountedIds: new Set(['r', 'a', 'b', 'c']),
    style: applyUserStyle(themeStyle('classic'), {
      rules: {
        nodes: [{ match: { type: 'svc' }, style: { fill: '#123456' } }],
        edges: [{ match: { relation: 'calls' }, style: { stroke: '#abcdef' } }],
      },
    }),
    nodeStyleFn: null,
    edgeStyleFn: null,
    labelFormatter: null,
    semanticZoomLod: new SemanticZoomLodState(),
    rendererRegistry: new RendererRegistry(),
  })

  it('applies type rules and selection state', () => {
    const e = env()
    resolver.refreshCaches(e)
    const paintA = resolver.resolveNode(e, 'a', { projectedScale: 1, diskRadius: 0.2 })
    expect(paintA.fill).toBe('#123456')
    const paintB = resolver.resolveNode(e, 'b', { projectedScale: 1, diskRadius: 0.3 })
    expect(paintB.stroke).toBe(e.style.nodes.states.selected.stroke || e.style.nodes.stroke)
  })

  it('graphDistance differs from treeDepth on shortcut edge', () => {
    const gd = graphDistanceUndirected(ig, 'a', 'c')
    expect(gd).toBe(1)
    const e = env()
    resolver.refreshCaches(e)
    const ctx = resolver.nodeContext(e, 'c', { projectedScale: 1, diskRadius: 0.4 })
    expect(ctx.graphDistance).toBe(1)
    expect(ctx.treeDepth).toBe(2)
  })

  it('catches throwing style functions via onStyleFnError', () => {
    const errors: Error[] = []
    const e = env()
    e.nodeStyleFn = () => {
      throw new Error('boom')
    }
    e.onStyleFnError = (err: Error) => errors.push(err)
    resolver.resolveNode(e, 'a', { projectedScale: 1, diskRadius: 0.1 })
    expect(errors).toHaveLength(1)
  })

  it('clamps scaling', () => {
    expect(clamp(5, 2, 4)).toBe(4)
    const paint = resolver.resolveNode(env(), 'a', { projectedScale: 0.01, diskRadius: 0.5 })
    expect(paint.screenRadiusPx).toBeLessThanOrEqual(env().style.nodes.maxScreenRadiusPx)
    expect(paint.screenRadiusPx).toBeGreaterThanOrEqual(env().style.nodes.minScreenRadiusPx)
  })
})

describe('style manager isolation', () => {
  it('two managers do not share resolved config', () => {
    const a = new StyleManager('light')
    const b = new StyleManager('dark')
    a.updateStyle({ nodes: { fill: '#111111' } })
    expect(b.getResolved().nodes.fill).not.toBe('#111111')
  })
})

describe('deep merge precedence', () => {
  it('later theme overrides library defaults', () => {
    const t = themeStyle('dark')
    expect(t.disk.background).not.toBe(LIBRARY_DEFAULT_STYLE.disk.background)
    const merged = deepMergeStyle(themeStyle('classic'), { disk: { background: '#101010' } })
    expect(merged.disk.background).toBe('#101010')
  })
})