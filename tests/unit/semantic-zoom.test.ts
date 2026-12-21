import { describe, expect, it, vi } from 'vitest'
import { SemanticZoomLodState, metricValue } from '../../src/style/semantic-zoom.js'
import type { NodeStyleContext } from '../../src/style/types.js'
import { sanitizeImageUrl } from '../../src/style/image-url.js'
import { StyleManager } from '../../src/style/manager.js'
import { PoincareError } from '../../src/errors.js'

function ctx(partial: Partial<NodeStyleContext>): NodeStyleContext {
  return {
    isFocused: false,
    isSelected: false,
    isHovered: false,
    isFocusRelated: false,
    isPeripheral: false,
    isDisabled: false,
    graphDistance: 2,
    treeDepth: 2,
    hyperbolicDistance: 1,
    screenDistance: 100,
    diskRadius: 0.5,
    projectedScale: 1,
    screenRadiusPx: 12,
    degree: 2,
    inDegree: 1,
    outDegree: 1,
    lod: 'detailed',
    ...partial,
  }
}

const config = {
  enabled: true,
  metric: 'diskRadius' as const,
  detailedThreshold: 0.35,
  nearThreshold: 0.72,
  hysteresis: 0.05,
  levels: {},
}

describe('semantic zoom LOD', () => {
  it('classifies peripheral, near, and detailed', () => {
    const lod = new SemanticZoomLodState()
    expect(lod.classify('a', config, ctx({ diskRadius: 0.1 }))).toBe('detailed')
    expect(lod.classify('b', config, ctx({ diskRadius: 0.5 }))).toBe('near')
    expect(lod.classify('c', config, ctx({ diskRadius: 0.9 }))).toBe('peripheral')
  })

  it('applies hysteresis anti-flicker near thresholds', () => {
    const lod = new SemanticZoomLodState()
    lod.classify('n', config, ctx({ diskRadius: 0.3 }))
    expect(lod.classify('n', config, ctx({ diskRadius: 0.38 }))).toBe('detailed')
    expect(lod.classify('n', config, ctx({ diskRadius: 0.42 }))).toBe('near')
  })

  it('isolates LOD state per instance', () => {
    const a = new SemanticZoomLodState()
    const b = new SemanticZoomLodState()
    a.classify('n', config, ctx({ diskRadius: 0.1 }))
    expect(b.classify('n', config, ctx({ diskRadius: 0.9 }))).toBe('peripheral')
  })

  it('returns detailed when disabled', () => {
    const lod = new SemanticZoomLodState()
    expect(lod.classify('x', { ...config, enabled: false }, ctx({ diskRadius: 0.99 }))).toBe('detailed')
  })
})

describe('metricValue', () => {
  it('reads graphDistance', () => {
    expect(metricValue(ctx({ graphDistance: 3 }), 'graphDistance')).toBe(3)
  })
})

describe('screenRadiusPx LOD (inverted)', () => {
  const screenCfg = {
    enabled: true,
    metric: 'screenRadiusPx' as const,
    detailedThreshold: 24,
    nearThreshold: 12,
    hysteresis: 2,
    levels: {},
  }

  it('classifies larger radius as more detailed', () => {
    const lod = new SemanticZoomLodState()
    expect(lod.classify('a', screenCfg, ctx({ screenRadiusPx: 30 }))).toBe('detailed')
    expect(lod.classify('b', screenCfg, ctx({ screenRadiusPx: 15 }))).toBe('near')
    expect(lod.classify('c', screenCfg, ctx({ screenRadiusPx: 8 }))).toBe('peripheral')
  })

  it('applies inverted hysteresis for screenRadiusPx', () => {
    const lod = new SemanticZoomLodState()
    lod.classify('n', screenCfg, ctx({ screenRadiusPx: 30 }))
    expect(lod.classify('n', screenCfg, ctx({ screenRadiusPx: 23 }))).toBe('detailed')
    expect(lod.classify('n', screenCfg, ctx({ screenRadiusPx: 20 }))).toBe('near')
  })
})

describe('sanitizeImageUrl', () => {
  const png =
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='

  it('accepts https and raster base64', () => {
    expect(sanitizeImageUrl('https://example.com/x.png')).toBe('https://example.com/x.png')
    expect(sanitizeImageUrl(png)).toBe(png)
  })

  it('rejects unsafe schemes', () => {
    expect(() => sanitizeImageUrl('javascript:alert(1)', true)).toThrow(PoincareError)
    expect(() => sanitizeImageUrl('http://x', true)).toThrow(PoincareError)
    expect(() => sanitizeImageUrl('data:image/svg+xml,<svg/>', true)).toThrow(PoincareError)
    expect(sanitizeImageUrl('blob:x', false)).toBeNull()
  })
})

describe('custom renderer registry', () => {
  it('resetStyle preserves registered renderers', () => {
    const mgr = new StyleManager('classic')
    const reg = mgr.renderers
    const dispose = vi.fn()
    mgr.registerNodeRenderer('badge', { mount: vi.fn(), update: vi.fn(), dispose })
    mgr.resetStyle()
    expect(reg.listNodeRenderers()).toContain('badge')
    mgr.unregisterNodeRenderer('badge')
    dispose()
  })
})