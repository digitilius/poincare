import { describe, expect, it } from 'vitest'
import { RendererErrorDeduper } from '../../src/style/renderer-errors.js'

describe('RendererErrorDeduper', () => {
  it('dedupes per renderer phase and element until epoch changes', () => {
    const d = new RendererErrorDeduper()
    expect(d.shouldEmit(1, 'dot', 'update', 'n1')).toBe(true)
    expect(d.shouldEmit(1, 'dot', 'update', 'n1')).toBe(false)
    expect(d.shouldEmit(1, 'dot', 'mount', 'n1')).toBe(true)
    expect(d.shouldEmit(2, 'dot', 'update', 'n1')).toBe(true)
  })
})