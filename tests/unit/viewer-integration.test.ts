import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { MountResult } from '../../src/graph/mount.js'
import type { PoincareGraphInput, PoincareViewOptions } from '../../src/types.js'
import { PoincareError } from '../../src/errors.js'

const graph: PoincareGraphInput = {
  nodes: [
    { id: 'a', label: 'A' },
    { id: 'b', label: 'B' },
    { id: 'hub', label: 'Hub' },
    { id: 'c', label: 'C' },
  ],
  edges: [
    { id: 'ab', source: 'a', target: 'b', directed: true, relation: 'r' },
    { id: 'ah', source: 'a', target: 'hub', directed: true, relation: 'r' },
    { id: 'bc', source: 'b', target: 'c', directed: true, relation: 'r' },
  ],
}

const hubMount = {
  sessionRootId: 'a',
  hubPolicy: { isHub: ({ node }: { node: { id: string } }) => node.id === 'hub' },
  restrictToSessionComponent: true,
}

let rebuildCount = 0
let focusId = 'a'
const gotoOrder: string[] = []
let gotoDelayMs = 0
let mockScale = 0.05
const mockBounds = { min: 0.01, max: 0.2, initial: 0.05 }
let instantScaleCalls = 0
let animatedScaleCalls = 0

vi.mock('../../src/adapter/hypertree-adapter.js', () => ({
  HypertreeAdapter: class {
    initialMountMs = 3
    constructor(
      _parent: HTMLElement,
      _full: unknown,
      _input: PoincareGraphInput,
      _sessionRoot: string,
      startFocus: string,
      public viewOptions: PoincareViewOptions,
      _pack: MountResult,
      _mount?: unknown,
    ) {
      focusId = startFocus
    }
    setNodeClickHandler() {}
    setSelectionToggleHandler() {}
    setSelection() {}
    applyStylesFromManager() {}
    async init(id: string) {
      focusId = id
    }
    getFocusId() {
      return focusId
    }
    getVisualCenterId() {
      return focusId
    }
    getMountGraph() {
      const nodes = graph.nodes.filter((n) => n.id !== 'hub' || this.viewOptions.hubs === 'show')
      return { nodes, edges: graph.edges }
    }
    getMountedNodeIds() {
      const ids = ['a', 'b', 'c']
      if (this.viewOptions.hubs === 'show') ids.push('hub')
      return ids
    }
    getNodeIndex() {
      return {
        get: (id: string) => graph.nodes.find((n) => n.id === id) ?? null,
      }
    }
    getRebuildCount() {
      return rebuildCount
    }
    isNodeMounted(id: string) {
      if (id === 'hub' && this.viewOptions.hubs === 'hide') return false
      return graph.nodes.some((n) => n.id === id)
    }
    async remountFromMountPack(_pack: MountResult, preserve: string) {
      rebuildCount += 1
      focusId = preserve
    }
    async goto(id: string) {
      if (gotoDelayMs) await new Promise((r) => setTimeout(r, gotoDelayMs))
      gotoOrder.push(id)
      focusId = id
      return { mechanism: 'c-goto' as const, ms: 1, renderedCenterDistance: 0 }
    }
    async applyViewOptionChange() {}
    getStyleEpoch() {
      return 0
    }
    setScaleChangeHandler() {}
    clearPinnedScale() {}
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
    applyScaleImmediate(scale: number) {
      instantScaleCalls += 1
      mockScale = scale
    }
    async applyScaleAnimated(scale: number) {
      animatedScaleCalls += 1
      mockScale = scale
    }
    destroy() {}
  },
}))

describe('PoincareViewer (adapter mocked)', () => {
  let PoincareViewer: typeof import('../../src/viewer.js').PoincareViewer
  let container: HTMLDivElement

  beforeEach(async () => {
    rebuildCount = 0
    gotoOrder.length = 0
    gotoDelayMs = 0
    focusId = 'a'
    mockScale = 0.05
    instantScaleCalls = 0
    animatedScaleCalls = 0
    container = document.createElement('div')
    document.body.appendChild(container)
    ;({ PoincareViewer } = await import('../../src/viewer.js'))
  })

  it('serializes navigation through the queue', async () => {
    gotoDelayMs = 40
    const viewer = new PoincareViewer({
      container,
      graph,
      initialFocus: 'a',
      mount: hubMount,
      view: { hubs: 'hide', edges: 'focus', labels: 'priority', nodes: 'all' },
      width: 400,
      height: 400,
    })
    await viewer.ready
    const p1 = viewer.focus('b')
    const p2 = viewer.focus('c')
    await Promise.all([p1, p2])
    expect(gotoOrder).toEqual(['b', 'c'])
    expect(viewer.getFocusId()).toBe('c')
    viewer.destroy()
    await expect(viewer.focus('a')).rejects.toMatchObject({ code: 'DESTROYED' })
  })

  it('setOptions hubs triggers rebuild and c-rebuild mechanism', async () => {
    const viewer = new PoincareViewer({
      container,
      graph,
      initialFocus: 'a',
      mount: hubMount,
      view: { hubs: 'hide', edges: 'focus', labels: 'priority', nodes: 'all' },
      width: 400,
      height: 400,
    })
    await viewer.ready
    await viewer.setOptions({ hubs: 'show' })
    const d = viewer.getDiagnostics()
    expect(d.rebuildCount).toBe(1)
    expect(d.lastMechanism).toBe('c-rebuild')
    viewer.destroy()
  })

  it('FOCUS_HIDDEN_HUB when focusing a filtered hub', async () => {
    const viewer = new PoincareViewer({
      container,
      graph,
      initialFocus: 'a',
      mount: hubMount,
      view: { hubs: 'hide', edges: 'focus', labels: 'priority', nodes: 'all' },
      width: 400,
      height: 400,
    })
    await viewer.ready
    await expect(viewer.focus('hub')).rejects.toMatchObject({ code: 'FOCUS_HIDDEN_HUB' })
    viewer.destroy()
  })
})