import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { MountResult } from '../../src/graph/mount.js'
import type { PoincareGraphInput, PoincareViewOptions } from '../../src/types.js'
import { PoincareError } from '../../src/errors.js'

const graph: PoincareGraphInput = {
  nodes: [
    { id: 'a', label: 'A' },
    { id: 'b', label: 'B' },
  ],
  edges: [{ id: 'ab', source: 'a', target: 'b', directed: true, relation: 'r' }],
}

let mockScale = 0.04
let scaleHandler: ((p: { scale: number; min: number; max: number }) => void) | undefined
let pinnedCleared = false
let instantCalls: number[] = []
let animatedCalls: number[] = []
let animatedDelayMs = 0
let remountCount = 0
let pinnedScale: number | null = null
let mockBounds = { min: 0.01, max: 0.16, initial: 0.04 }

vi.mock('../../src/adapter/hypertree-adapter.js', () => ({
  HypertreeAdapter: class {
    initialMountMs = 1
    constructor(
      _parent: HTMLElement,
      _full: unknown,
      _input: PoincareGraphInput,
      _sessionRoot: string,
      startFocus: string,
      public viewOptions: PoincareViewOptions,
      _pack: MountResult,
    ) {
      void startFocus
    }
    setNodeClickHandler() {}
    setSelectionToggleHandler() {}
    setSelection() {}
    applyStylesFromManager() {}
    async init() {}
    getFocusId() {
      return 'a'
    }
    getVisualCenterId() {
      return 'a'
    }
    getMountGraph() {
      return { nodes: graph.nodes, edges: graph.edges }
    }
    getMountedNodeIds() {
      return ['a', 'b']
    }
    getNodeIndex() {
      return { get: (id: string) => graph.nodes.find((n) => n.id === id) ?? null }
    }
    getRebuildCount() {
      return remountCount
    }
    isNodeMounted() {
      return true
    }
    async remountFromMountPack() {
      remountCount += 1
      if (mockScale !== mockBounds.initial) {
        mockScale = mockBounds.min + 0.03
      }
    }
    async goto() {
      return { mechanism: 'c-goto' as const, ms: 0, renderedCenterDistance: 0 }
    }
    async applyViewOptionChange() {
      remountCount += 1
      mockBounds = { ...mockBounds, initial: mockBounds.initial + 0.01 }
      if (pinnedScale != null) mockScale = pinnedScale
      else mockScale = mockBounds.initial
    }
    getStyleEpoch() {
      return 0
    }
    setScaleChangeHandler(h: typeof scaleHandler) {
      scaleHandler = h
    }
    clearPinnedScale() {
      pinnedCleared = true
      pinnedScale = null
    }
    assertFiniteScale(scale: number) {
      if (!Number.isFinite(scale)) throw new PoincareError('INVALID_SCALE')
      return scale
    }
    getScale() {
      return mockScale
    }
    getScaleBounds() {
      return { ...mockBounds }
    }
    applyScaleImmediate(scale: number, pin = true) {
      instantCalls.push(scale)
      mockScale = scale
      if (pin) pinnedScale = scale
      scaleHandler?.({ scale: mockScale, min: mockBounds.min, max: mockBounds.max })
    }
    async applyScaleAnimated(scale: number, pin = true) {
      animatedCalls.push(scale)
      if (animatedDelayMs) await new Promise((r) => setTimeout(r, animatedDelayMs))
      mockScale = scale
      if (pin) pinnedScale = scale
      scaleHandler?.({ scale: mockScale, min: mockBounds.min, max: mockBounds.max })
    }
    destroy() {}
  },
}))

describe('PoincareViewer scale API', () => {
  let PoincareViewer: typeof import('../../src/viewer.js').PoincareViewer
  let container: HTMLDivElement

  beforeEach(async () => {
    mockScale = 0.04
    mockBounds = { min: 0.01, max: 0.16, initial: 0.04 }
    pinnedScale = null
    pinnedCleared = false
    instantCalls = []
    animatedCalls = []
    animatedDelayMs = 0
    remountCount = 0
    scaleHandler = undefined
    container = document.createElement('div')
    document.body.appendChild(container)
    ;({ PoincareViewer } = await import('../../src/viewer.js'))
  })

  it('getScale and getScaleBounds', async () => {
    const viewer = new PoincareViewer({ container, graph, width: 300, height: 300 })
    await viewer.ready
    expect(viewer.getScale()).toBe(0.04)
    expect(viewer.getScaleBounds()).toEqual(mockBounds)
    viewer.destroy()
  })

  it('rejects non-finite setScale', async () => {
    const viewer = new PoincareViewer({ container, graph, width: 300, height: 300 })
    await viewer.ready
    await expect(viewer.setScale(Number.NaN)).rejects.toMatchObject({ code: 'INVALID_SCALE' })
    viewer.destroy()
  })

  it('instant setScale bypasses animation queue', async () => {
    const viewer = new PoincareViewer({ container, graph, width: 300, height: 300 })
    await viewer.ready
    const p1 = viewer.setScale(0.08, { animate: false })
    const p2 = viewer.setScale(0.09, { animate: false })
    await Promise.all([p1, p2])
    expect(instantCalls).toEqual([0.08, 0.09])
    expect(animatedCalls).toEqual([])
    viewer.destroy()
  })

  it('coalesces animated setScale to latest target', async () => {
    animatedDelayMs = 30
    const viewer = new PoincareViewer({ container, graph, width: 300, height: 300 })
    await viewer.ready
    const p1 = viewer.setScale(0.06, { animate: true })
    const p2 = viewer.setScale(0.07, { animate: true })
    await Promise.all([p1, p2])
    expect(animatedCalls).toEqual([0.07])
    expect(viewer.getScale()).toBe(0.07)
    viewer.destroy()
  })

  it('resetScale clears pin and uses initial', async () => {
    const viewer = new PoincareViewer({ container, graph, width: 300, height: 300 })
    await viewer.ready
    await viewer.setScale(0.11, { animate: false })
    pinnedCleared = false
    await viewer.resetScale({ animate: false })
    expect(pinnedCleared).toBe(true)
    expect(instantCalls.at(-1)).toBe(mockBounds.initial)
    viewer.destroy()
  })

  it('scaleChanged events', async () => {
    const viewer = new PoincareViewer({ container, graph, width: 300, height: 300 })
    await viewer.ready
    const payloads: unknown[] = []
    viewer.on('scaleChanged', (p) => payloads.push(p))
    await viewer.setScale(0.055, { animate: false })
    expect(payloads).toEqual([{ scale: 0.055, min: mockBounds.min, max: mockBounds.max }])
    viewer.destroy()
  })

  it('DESTROYED after destroy', async () => {
    const viewer = new PoincareViewer({ container, graph, width: 300, height: 300 })
    await viewer.ready
    viewer.destroy()
    expect(() => viewer.getScale()).toThrow(PoincareError)
    await expect(viewer.setScale(0.05)).rejects.toMatchObject({ code: 'DESTROYED' })
  })

  it('setOptions remount preserves user scale (instant re-apply)', async () => {
    const viewer = new PoincareViewer({ container, graph, width: 300, height: 300 })
    await viewer.ready
    await viewer.setScale(0.12, { animate: false })
    await viewer.setOptions({ labels: 'off' })
    expect(viewer.getScale()).toBe(0.12)
    viewer.destroy()
  })

  it('resetScale clears pin so remount uses new initλ', async () => {
    const viewer = new PoincareViewer({ container, graph, width: 300, height: 300 })
    await viewer.ready
    await viewer.setScale(0.11, { animate: false })
    expect(pinnedScale).toBe(0.11)
    await viewer.resetScale({ animate: false })
    expect(pinnedScale).toBeNull()
    await viewer.setOptions({ labels: 'off' })
    expect(viewer.getScale()).toBe(mockBounds.initial)
    expect(viewer.getScale()).not.toBe(0.11)
    viewer.destroy()
  })
})