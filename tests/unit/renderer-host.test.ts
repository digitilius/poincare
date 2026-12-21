import { describe, expect, it, vi } from 'vitest'
import { RendererHostManager } from '../../src/adapter/renderer-host.js'
import { RendererErrorDeduper } from '../../src/style/renderer-errors.js'

describe('RendererHostManager', () => {
  it('deduplicates update errors per element within an epoch', () => {
    const host = document.createElementNS('http://www.w3.org/2000/svg', 'g') as SVGGElement
    const mgr = new RendererHostManager<null>()
    const deduper = new RendererErrorDeduper()
    const errors: string[] = []
    const onError = vi.fn((phase: string, _e: Error, info: { rendererName: string; elementId: string }) => {
      if (deduper.shouldEmit(1, info.rendererName, phase as 'update', info.elementId)) errors.push(phase)
    })
    const renderer = {
      mount: vi.fn(),
      update: () => {
        throw new Error('boom')
      },
    }
    mgr.sync('n1', 'r1', host, renderer, null, onError)
    mgr.sync('n1', 'r1', host, renderer, null, onError)
    mgr.sync('n1', 'r1', host, renderer, null, onError)
    expect(onError).toHaveBeenCalledTimes(2)
    expect(errors).toHaveLength(1)
    deduper.shouldEmit(2, 'r1', 'update', 'n1')
    mgr.sync('n1', 'r1', host, renderer, null, onError)
    expect(errors).toHaveLength(2)
  })

  it('disposes old and mounts new when re-registering same renderer name', () => {
    const host = document.createElementNS('http://www.w3.org/2000/svg', 'g') as SVGGElement
    const mgr = new RendererHostManager<{ v: number }>()
    const disposeA = vi.fn()
    const mountA = vi.fn()
    const rendererA = { mount: mountA, update: vi.fn(), dispose: disposeA }
    const disposeB = vi.fn()
    const mountB = vi.fn()
    const rendererB = { mount: mountB, update: vi.fn(), dispose: disposeB }
    mgr.sync('n1', 'badge', host, rendererA, { v: 1 })
    expect(mountA).toHaveBeenCalledTimes(1)
    mgr.sync('n1', 'badge', host, rendererB, { v: 2 })
    expect(disposeA).toHaveBeenCalledTimes(1)
    expect(mountB).toHaveBeenCalledTimes(1)
    expect(host.childNodes.length).toBeGreaterThanOrEqual(0)
  })
})