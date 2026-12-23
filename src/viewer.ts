import { HypertreeAdapter } from './adapter/hypertree-adapter.js'
import { isNeighborShownInView } from './adapter/focus-semantics.js'
import { PoincareError } from './errors.js'
import { buildMountGraph, buildMountGraphForFocus, isHiddenHub, resolveSessionRoot } from './graph/mount.js'
import { indexGraph } from './graph/model.js'
import { buildNeighborhood } from './graph/neighborhood.js'
import { validateGraph } from './graph/validate.js'
import { FocusHistory } from './history.js'
import { createInstanceId } from './instance/id.js'
import { StyleManager } from './style/manager.js'
import type { PoincareStyleInput, PoincareThemeName } from './style/types.js'
import {
  DEFAULT_VIEW_OPTIONS,
  type PoincareDiagnostics,
  type PoincareEventMap,
  type PoincareFocusOptions,
  type PoincareFocusResult,
  type PoincareScaleBounds,
  type PoincareScaleOptions,
  type PoincareGraphInput,
  type PoincareNeighborhood,
  type PoincareViewOptions,
  type PoincareViewerOptions,
} from './types.js'

type EventHandler<K extends keyof PoincareEventMap> = (payload: PoincareEventMap[K]) => void

export class PoincareViewer {
  readonly ready: Promise<void>
  readonly instanceId: string

  private destroyed = false
  private graph: PoincareGraphInput
  private mountPolicy: PoincareViewerOptions['mount']
  private viewOptions: PoincareViewOptions
  private sessionRootId: string
  private adapter!: HypertreeAdapter
  private history!: FocusHistory
  private styleManager!: StyleManager
  private selection = new Set<string>()
  private lastRenderedCenterDistance: number | null = null
  private lastMechanism: string | null = null
  private queue: Promise<unknown> = Promise.resolve()
  private scaleAnimTail: Promise<void> = Promise.resolve()
  private pendingAnimatedScale: number | undefined
  private listeners = new Map<keyof PoincareEventMap, Set<EventHandler<keyof PoincareEventMap>>>()
  private readyResolve!: () => void
  private readyReject!: (e: Error) => void
  private container: HTMLElement

  constructor(options: PoincareViewerOptions) {
    this.container = options.container
    this.instanceId = createInstanceId()
    this.container.classList.add('poincare-viewer')
    this.container.dataset.poincareInstance = this.instanceId
    const w = options.width ?? 900
    const h = options.height ?? 900
    this.container.style.width = `${w}px`
    this.container.style.height = `${h}px`
    this.container.style.position = 'relative'

    this.mountPolicy = options.mount
    this.viewOptions = { ...DEFAULT_VIEW_OPTIONS, ...options.view }
    this.graph = validateGraph(options.graph, options.initialFocus)

    const ig = indexGraph(this.graph)
    this.sessionRootId = resolveSessionRoot(ig, this.mountPolicy, options.initialFocus)
    const focusId = options.initialFocus ?? this.sessionRootId

    if (this.viewOptions.hubs === 'hide' && isHiddenHub(this.graph, this.sessionRootId, 'hide', this.mountPolicy)) {
      throw new PoincareError('SESSION_ROOT_FILTERED')
    }

    this.history = new FocusHistory(focusId)
    this.styleManager = new StyleManager(options.theme, options.style)

    this.ready = new Promise<void>((res, rej) => {
      this.readyResolve = res
      this.readyReject = rej
    })

    void this.bootstrap(focusId).catch((e) => {
      this.emit('error', { error: e instanceof Error ? e : new Error(String(e)) })
      this.readyReject(e)
    })
  }

  private async bootstrap(focusId: string): Promise<void> {
    const full = indexGraph(this.graph)
    const pack = buildMountGraph(this.graph, this.sessionRootId, this.viewOptions.hubs, this.mountPolicy)
    this.adapter = new HypertreeAdapter(
      this.container,
      full,
      this.graph,
      pack.sessionRootId,
      focusId,
      this.viewOptions,
      pack,
      this.mountPolicy,
      this.instanceId,
      this.styleManager,
      (error) => this.emit('error', { error }),
    )
    this.styleManager.setOnApply(() => {
      if (!this.destroyed) this.adapter.applyStylesFromManager()
    })
    this.adapter.setSelectionToggleHandler((id) => {
      void this.enqueue(async () => {
        this.toggleSelection(id)
      })
    })
    this.adapter.setNodeClickHandler((id) => {
      void this.enqueue(() => this.navigateFocus(id).then(() => undefined))
    })
    this.adapter.setScaleChangeHandler((payload) => {
      if (!this.destroyed) this.emit('scaleChanged', payload)
    })
    await this.adapter.init(focusId)
    this.readyResolve()
    this.emit('ready', undefined)
    this.emitNeighborhood()
    this.emitHistory()
  }

  private toggleSelection(id: string): void {
    if (this.selection.has(id)) this.selection.delete(id)
    else this.selection.add(id)
    this.adapter.setSelection(this.selection)
    this.emitSelection()
  }

  private emitSelection(): void {
    this.emit('selectionChange', { selection: this.getSelection() })
  }

  private emit<K extends keyof PoincareEventMap>(type: K, payload: PoincareEventMap[K]): void {
    const set = this.listeners.get(type)
    if (!set) return
    for (const fn of set) (fn as EventHandler<K>)(payload)
  }

  on<K extends keyof PoincareEventMap>(type: K, fn: EventHandler<K>): () => void {
    if (!this.listeners.has(type)) this.listeners.set(type, new Set())
    this.listeners.get(type)!.add(fn as EventHandler<keyof PoincareEventMap>)
    return () => this.listeners.get(type)?.delete(fn as EventHandler<keyof PoincareEventMap>)
  }

  private assertAlive(): void {
    if (this.destroyed) throw new PoincareError('DESTROYED')
  }

  private enqueue<T>(fn: () => Promise<T>): Promise<T> {
    const run = this.queue.then(() => {
      this.assertAlive()
      return fn()
    })
    this.queue = run.catch(() => {})
    return run
  }

  private focusResult(): PoincareFocusResult {
    return {
      focusId: this.getFocusId(),
      mechanism: this.lastMechanism,
      renderedCenterDistance: this.lastRenderedCenterDistance,
      rebuildCount: this.adapter?.getRebuildCount() ?? 0,
    }
  }

  private recordMechanism(adapterMechanism: string, rebuilt: boolean): void {
    this.lastMechanism = rebuilt || adapterMechanism === 'c-rebuild' ? 'c-rebuild' : adapterMechanism
  }

  getFocusId(): string {
    return this.adapter?.getFocusId() ?? this.history.getCurrent()
  }

  getVisualCenterId(): string | null {
    return this.adapter?.getVisualCenterId() ?? null
  }

  getOptions(): PoincareViewOptions {
    return { ...this.viewOptions }
  }

  getDiagnostics(): PoincareDiagnostics {
    return {
      focusId: this.getFocusId(),
      visualCenterId: this.getVisualCenterId(),
      mountedNodeCount: this.adapter?.getMountGraph().nodes.length ?? 0,
      rebuildCount: this.adapter?.getRebuildCount() ?? 0,
      styleEpoch: this.adapter?.getStyleEpoch() ?? this.styleManager?.getEpoch() ?? 0,
      lastMechanism: this.lastMechanism,
      renderedCenterDistance: this.lastRenderedCenterDistance,
      initialMountMs: this.adapter?.initialMountMs ?? null,
      options: this.getOptions(),
      theme: this.getTheme(),
    }
  }

  getHistory(): ReturnType<FocusHistory['snapshot']> {
    return this.history.snapshot()
  }

  getMountedNodeIds(): string[] {
    return this.adapter?.getMountedNodeIds() ?? []
  }

  getNeighborhood(): PoincareNeighborhood {
    const focusId = this.getFocusId()
    const mountedSet = new Set(this.adapter.getMountedNodeIds())
    const index = this.adapter.getNodeIndex()
    return buildNeighborhood(this.graph, focusId, {
      mountedSet,
      hubsMode: this.viewOptions.hubs,
      mount: this.mountPolicy,
      visibleInView: (id) => isNeighborShownInView(this.container, index, id, this.instanceId),
    })
  }

  getTheme(): PoincareThemeName {
    this.assertAlive()
    return this.styleManager.getTheme()
  }

  setTheme(theme: PoincareThemeName): void {
    this.assertAlive()
    this.styleManager.setTheme(theme)
  }

  setStyle(style: PoincareStyleInput): void {
    this.assertAlive()
    this.styleManager.setStyle(style)
  }

  updateStyle(partial: PoincareStyleInput): void {
    this.assertAlive()
    this.styleManager.updateStyle(partial)
  }

  getStyle(): import('./style/types.js').PoincareStyleConfig {
    this.assertAlive()
    return this.styleManager.getResolved()
  }

  resetStyle(): void {
    this.assertAlive()
    this.styleManager.resetStyle()
  }

  exportStyle(): string {
    this.assertAlive()
    return this.styleManager.exportStyle()
  }

  importStyle(json: string): void {
    this.assertAlive()
    this.styleManager.importStyle(json)
  }

  setNodeStyle(fn: import('./style/types.js').NodeStyleFn | null): void {
    this.assertAlive()
    this.styleManager.setNodeStyle(fn)
  }

  setEdgeStyle(fn: import('./style/types.js').EdgeStyleFn | null): void {
    this.assertAlive()
    this.styleManager.setEdgeStyle(fn)
  }

  setLabelFormatter(fn: import('./style/types.js').LabelFormatter | null): void {
    this.assertAlive()
    this.styleManager.setLabelFormatter(fn)
  }

  refreshStyles(): void {
    this.assertAlive()
    this.styleManager.refreshStyles()
  }

  registerNodeRenderer(name: string, renderer: import('./style/types.js').NodeRenderer): void {
    this.assertAlive()
    this.styleManager.registerNodeRenderer(name, renderer)
  }

  unregisterNodeRenderer(name: string): void {
    this.assertAlive()
    this.styleManager.unregisterNodeRenderer(name)
  }

  registerEdgeRenderer(name: string, renderer: import('./style/types.js').EdgeRenderer): void {
    this.assertAlive()
    this.styleManager.registerEdgeRenderer(name, renderer)
  }

  unregisterEdgeRenderer(name: string): void {
    this.assertAlive()
    this.styleManager.unregisterEdgeRenderer(name)
  }

  select(ids: string[]): void {
    this.assertAlive()
    for (const id of ids) this.selection.add(id)
    this.adapter.setSelection(this.selection)
    this.emitSelection()
  }

  deselect(ids: string[]): void {
    this.assertAlive()
    for (const id of ids) this.selection.delete(id)
    this.adapter.setSelection(this.selection)
    this.emitSelection()
  }

  clearSelection(): void {
    this.assertAlive()
    this.selection.clear()
    this.adapter.setSelection(this.selection)
    this.emitSelection()
  }

  getSelection(): string[] {
    return [...this.selection].sort()
  }

  getScale(): number {
    this.assertAlive()
    return this.adapter.getScale()
  }

  getScaleBounds(): PoincareScaleBounds {
    this.assertAlive()
    return this.adapter.getScaleBounds()
  }

  setScale(scale: number, options?: PoincareScaleOptions): Promise<void> {
    try {
      this.assertAlive()
      this.adapter.assertFiniteScale(scale)
    } catch (e) {
      return Promise.reject(e)
    }
    const animate = options?.animate !== false
    if (!animate) {
      try {
        this.adapter.applyScaleImmediate(scale)
      } catch (e) {
        return Promise.reject(e)
      }
      return Promise.resolve()
    }
    this.pendingAnimatedScale = scale
    const run = this.scaleAnimTail.then(async () => {
      this.assertAlive()
      while (this.pendingAnimatedScale !== undefined) {
        const target = this.pendingAnimatedScale
        this.pendingAnimatedScale = undefined
        await this.adapter.applyScaleAnimated(target)
      }
    })
    this.scaleAnimTail = run.catch(() => {})
    return run
  }

  resetScale(options?: PoincareScaleOptions): Promise<void> {
    try {
      this.assertAlive()
    } catch (e) {
      return Promise.reject(e)
    }
    const { initial } = this.adapter.getScaleBounds()
    this.adapter.clearPinnedScale()
    const animate = options?.animate !== false
    if (!animate) {
      try {
        this.adapter.applyScaleImmediate(initial, false)
      } catch (e) {
        return Promise.reject(e)
      }
      return Promise.resolve()
    }
    const run = this.scaleAnimTail.then(async () => {
      this.assertAlive()
      await this.adapter.applyScaleAnimated(initial, false)
    })
    this.scaleAnimTail = run.catch(() => {})
    return run
  }

  private emitNeighborhood(): void {
    this.emit('neighborhoodChanged', this.getNeighborhood())
  }

  private emitHistory(): void {
    this.emit('historyChanged', { canBack: this.history.canBack(), canForward: this.history.canForward() })
  }

  private async navigateFocus(id: string, opts?: PoincareFocusOptions): Promise<PoincareFocusResult> {
    this.assertAlive()
    if (!indexGraph(this.graph).nodeById.has(id)) {
      throw new PoincareError('UNKNOWN_FOCUS', id)
    }
    if (this.viewOptions.hubs === 'hide' && isHiddenHub(this.graph, id, 'hide', this.mountPolicy)) {
      throw new PoincareError('FOCUS_HIDDEN_HUB', id)
    }

    const rebuildBefore = this.adapter.getRebuildCount()
    let remounted = false
    if (!this.adapter.isNodeMounted(id)) {
      const pack = buildMountGraphForFocus(this.graph, id, this.viewOptions.hubs, this.mountPolicy)
      await this.adapter.remountFromMountPack(pack, id)
      remounted = true
    }

    const prev = this.getFocusId()
    const push = opts?.pushHistory !== false
    if (push && id !== prev) this.history.push(id)

    const step = await this.adapter.goto(id)
    this.lastRenderedCenterDistance = step.renderedCenterDistance
    const rebuilt =
      remounted || this.adapter.getRebuildCount() > rebuildBefore || step.mechanism === 'c-rebuild'
    this.recordMechanism(step.mechanism, rebuilt)

    if (!this.destroyed) {
      this.emit('focusChanged', { focusId: id, previousFocusId: prev })
      this.emitNeighborhood()
      if (push && id !== prev) this.emitHistory()
    }
    return this.focusResult()
  }

  focus(id: string, opts?: PoincareFocusOptions): Promise<PoincareFocusResult> {
    return this.enqueue(() => this.navigateFocus(id, opts))
  }

  back(): Promise<PoincareFocusResult | null> {
    return this.enqueue(async () => {
      const target = this.history.backStep()
      if (!target) return null
      return this.navigateFocus(target, { pushHistory: false })
    }).then((r) => {
      this.emitHistory()
      return r
    })
  }

  forward(): Promise<PoincareFocusResult | null> {
    return this.enqueue(async () => {
      const target = this.history.forwardStep()
      if (!target) return null
      return this.navigateFocus(target, { pushHistory: false })
    }).then((r) => {
      this.emitHistory()
      return r
    })
  }

  setOptions(partial: Partial<PoincareViewOptions>): Promise<void> {
    return this.enqueue(async () => {
      const prev = { ...this.viewOptions }
      const next = { ...this.viewOptions, ...partial }
      this.viewOptions = next
      const rebuildBefore = this.adapter.getRebuildCount()

      if (next.hubs !== prev.hubs) {
        const pack = buildMountGraph(this.graph, this.sessionRootId, next.hubs, this.mountPolicy)
        const preserve = this.getFocusId()
        await this.adapter.applyViewOptionChange(prev, next)
        await this.adapter.remountFromMountPack(pack, preserve)
      } else {
        await this.adapter.applyViewOptionChange(prev, next)
      }

      if (this.adapter.getRebuildCount() > rebuildBefore) {
        this.lastMechanism = 'c-rebuild'
      }

      this.emit('optionsChanged', this.getOptions())
      this.emitNeighborhood()
    })
  }

  destroy(): void {
    if (this.destroyed) return
    this.destroyed = true
    this.styleManager.destroy()
    this.adapter?.destroy()
    delete this.container.dataset.poincareInstance
    this.container.classList.remove('poincare-viewer', 'poincare-reduced-motion')
    for (const prop of [
      '--pnc-disk-bg',
      '--pnc-disk-border',
      '--pnc-disk-border-width',
      '--pnc-label-color',
      '--pnc-label-font',
      '--pnc-label-size',
      '--pnc-transition-ms',
    ]) {
      this.container.style.removeProperty(prop)
    }
    this.container.replaceChildren()
    this.listeners.clear()
    this.adapter.setScaleChangeHandler(undefined)
    this.emit('destroyed', undefined)
    this.queue = this.queue.catch(() => {})
    this.scaleAnimTail = this.scaleAnimTail.catch(() => {})
  }
}