import { getSiteTheme, mapSiteThemeToViewer } from './theme-init'
import { springH4HubPolicy } from '../lib/spring-hub-policy'
import { springEdgeStyle, springNodeStyle } from '../lib/spring-styling'
import { cladeColor, cladeOf, treeOfLifeBaseStyle } from '../lib/tree-of-life-style'
import {
  filterFormula1Graph,
  FORMULA1_FILTER_HINT,
  pickFormula1Focus,
  type Formula1EraId,
} from '../lib/formula-1-filter'
import { formula1EdgeStyle, formula1NodeStyle } from '../lib/formula-1-style'
import {
  AI_MODELS_FILTER_HINT,
  filterAiModelsGraph,
  pickAiModelsFocus,
  type AiModelsFilterOptions,
  type AiModelsWeightFilter,
} from '../lib/ai-models-filter'
import {
  aiModelsEdgeStyle,
  aiModelsLabelFormatter,
  aiModelsNodeStyle,
  aiModelsViewerStyle,
} from '../lib/ai-models-style'
import type {
  PoincareGraphInput,
  PoincareNeighborhood,
  PoincareNode,
  PoincareViewer,
} from '@digitilius/poincare'

export type DemoShellHandle = { destroy: () => void }

type DemoSlug = 'tree-of-life' | 'code-explorer' | 'movie-universe' | 'formula-1' | 'ai-models'

const NEIGHBOR_LIST_LIMIT = 40
const STAGE_MIN_WIDTH_PX = 450

function collectNeighbors(n: PoincareNeighborhood): {
  items: Array<{ id: string; label: string }>
  more: number
} {
  const seen = new Set<string>()
  const out: Array<{ id: string; label: string }> = []
  const buckets = [...n.incoming, ...n.outgoing, ...n.both, ...n.undirected]
  for (const e of buckets) {
    if (!e.mounted || seen.has(e.id)) continue
    seen.add(e.id)
    out.push({ id: e.id, label: e.label })
  }
  const sorted = out.sort((a, b) => a.label.localeCompare(b.label))
  return {
    items: sorted.slice(0, NEIGHBOR_LIST_LIMIT),
    more: Math.max(0, sorted.length - NEIGHBOR_LIST_LIMIT),
  }
}

function measureStage(stage: HTMLElement) {
  const disk = stage.closest('[data-stage-disk]') as HTMLElement | null
  const width = Math.max(
    STAGE_MIN_WIDTH_PX,
    Math.floor((disk?.clientWidth ?? stage.clientWidth) || STAGE_MIN_WIDTH_PX),
  )
  const height = Math.max(280, Math.floor(width * 0.92))
  return { width, height }
}

function formatUsdPerMillion(perToken: string | undefined): string | null {
  if (perToken == null || perToken === '') return null
  const n = Number(perToken)
  if (!Number.isFinite(n)) return null
  const perM = n * 1_000_000
  if (perM === 0) return '$0 / 1M'
  if (perM < 0.01) return `$${perM.toFixed(4)} / 1M`
  return `$${perM.toFixed(2)} / 1M`
}

function formatAiModelsInspector(node: PoincareNode | undefined, labelById: Map<string, string>): string {
  if (!node) return '—'
  const label = labelById.get(node.id) ?? node.label
  const meta = (node.metadata ?? {}) as Record<string, unknown>
  const type = String(meta.type ?? 'unknown')
  const lines = [label, node.id, '', `Type: ${type}`]

  if (type === 'provider') {
    lines.push(`Provider: ${String(meta.providerSlug ?? '—')}`)
    return lines.join('\n')
  }
  if (type === 'capability') {
    lines.push(`Capability: ${String(meta.capability ?? '—')}`)
    return lines.join('\n')
  }
  if (type === 'model') {
    lines.push(`OpenRouter id: ${String(meta.openRouterId ?? '—')}`)
    lines.push(`Provider: ${String(meta.providerSlug ?? '—')}`)
    if (meta.created != null) {
      const d = new Date(Number(meta.created) * 1000)
      if (!Number.isNaN(d.getTime())) lines.push(`Released: ${d.toISOString().slice(0, 10)}`)
    }
    if (meta.contextLength != null) {
      lines.push(`Context: ${Number(meta.contextLength).toLocaleString('en-US')} tokens`)
    }
    const prompt = formatUsdPerMillion(meta.pricingPrompt as string | undefined)
    const completion = formatUsdPerMillion(meta.pricingCompletion as string | undefined)
    if (prompt) lines.push(`Pricing (prompt): ${prompt}`)
    if (completion) lines.push(`Pricing (completion): ${completion}`)
    const inp = (meta.inputModalities as string[] | undefined)?.join(', ') ?? '—'
    const out = (meta.outputModalities as string[] | undefined)?.join(', ') ?? '—'
    lines.push(`Modalities: ${inp} → ${out}`)
    lines.push(`Open-weight: ${meta.isOpenWeight ? 'yes' : 'no'}`)
    if (meta.huggingFaceId) lines.push(`Hugging Face: ${String(meta.huggingFaceId)}`)
    if (meta.reasoningMandatory != null) {
      lines.push(`Reasoning mandatory: ${meta.reasoningMandatory ? 'yes' : 'no'}`)
    }
    if (meta.reasoningDefaultEnabled != null) {
      lines.push(`Reasoning default: ${meta.reasoningDefaultEnabled ? 'enabled' : 'disabled'}`)
    }
    if (meta.knowledgeCutoff) lines.push(`Knowledge cutoff: ${String(meta.knowledgeCutoff)}`)
    return lines.join('\n')
  }
  return `${label}\n${node.id}`
}

function nodeMetaSummary(
  node: PoincareNode | undefined,
  labelById: Map<string, string>,
  slug: DemoSlug,
): string {
  if (slug === 'ai-models') return formatAiModelsInspector(node, labelById)
  if (!node) return '—'
  const label = labelById.get(node.id) ?? node.label
  const meta = node.metadata
  const hasMeta = meta != null && Object.keys(meta).length > 0
  if (!hasMeta) return `${label}\n${node.id}`
  return `${label}\n${node.id}\n\n${JSON.stringify(meta, null, 2)}`
}

const MOVIE_FILTER_EMPTY_MSG =
  'Keep Movies enabled with Actors and/or Directors to explore connections in this graph.'

function resolveSessionRoot(
  graph: PoincareGraphInput,
  preferred: string,
  focusId: string,
): string {
  const ids = new Set(graph.nodes.map((n) => n.id))
  if (ids.has(preferred)) return preferred
  if (ids.has(focusId)) return focusId
  const movie = graph.nodes.find((n) => (n.metadata as { type?: string })?.type === 'movie')
  if (movie) return movie.id
  return graph.nodes[0]?.id ?? preferred
}

function pickFocusId(graph: PoincareGraphInput, preferred: string, sessionRootId: string): string {
  const ids = new Set(graph.nodes.map((n) => n.id))
  if (ids.has(preferred)) return preferred
  if (ids.has(sessionRootId)) return sessionRootId
  return graph.nodes[0]?.id ?? preferred
}

function viewerPreflight(
  graph: PoincareGraphInput,
  slug: DemoSlug,
): { ok: true } | { ok: false; message: string } {
  const emptyMsg =
    slug === 'formula-1'
      ? FORMULA1_FILTER_HINT
      : slug === 'ai-models'
        ? AI_MODELS_FILTER_HINT
        : MOVIE_FILTER_EMPTY_MSG
  if (graph.nodes.length < 2) {
    return { ok: false, message: emptyMsg }
  }
  if (graph.edges.length === 0) {
    return { ok: false, message: emptyMsg }
  }
  return { ok: true }
}

function filterMovieGraph(
  full: PoincareGraphInput,
  types: { movie: boolean; actor: boolean; director: boolean },
): PoincareGraphInput {
  const allowed = new Set<string>()
  for (const n of full.nodes) {
    const t = (n.metadata as { type?: string })?.type
    if (t === 'movie' && types.movie) allowed.add(n.id)
    if (t === 'actor' && types.actor) allowed.add(n.id)
    if (t === 'director' && types.director) allowed.add(n.id)
  }
  const edges = full.edges.filter((e) => allowed.has(e.source) && allowed.has(e.target))
  for (const e of edges) {
    allowed.add(e.source)
    allowed.add(e.target)
  }
  return {
    nodes: full.nodes.filter((n) => allowed.has(n.id)),
    edges,
  }
}

export async function mountDemoShell(root: HTMLElement): Promise<DemoShellHandle> {
  const slug = root.dataset.slug as DemoSlug
  const graphUrl = root.dataset.graphUrl
  const initialFocus = root.dataset.initialFocus ?? ''
  const sessionRoot = root.dataset.sessionRoot ?? initialFocus
  const restrict = root.dataset.restrictComponent === 'true'

  const stage = root.querySelector<HTMLElement>('[data-stage]')
  const loading = root.querySelector<HTMLElement>('[data-loading]')
  const errEl = root.querySelector<HTMLElement>('[data-error]')
  const status = root.querySelector<HTMLElement>('[data-status]')
  const focusPanel = root.querySelector<HTMLElement>('[data-focus-panel]')
  const selectionPanel = root.querySelector<HTMLElement>('[data-selection-panel]')
  const neighbors = root.querySelector<HTMLUListElement>('[data-neighbor-list]')
  const searchInput = root.querySelector<HTMLInputElement>('[data-search-input]')
  const searchResults = root.querySelector<HTMLUListElement>('[data-search-results]')
  const backBtn = root.querySelector<HTMLButtonElement>('[data-history-back]')
  const fwdBtn = root.querySelector<HTMLButtonElement>('[data-history-forward]')
  const resetBtn = root.querySelector<HTMLButtonElement>('[data-reset-focus]')
  const fsBtn = root.querySelector<HTMLButtonElement>('[data-fullscreen]')
  const stageWrap = root.querySelector<HTMLElement>('[data-stage-wrap]')
  const filterHint = root.querySelector<HTMLElement>('[data-filter-hint]')

  if (
    !stage ||
    !loading ||
    !errEl ||
    !filterHint ||
    !status ||
    !focusPanel ||
    !selectionPanel ||
    !neighbors ||
    !searchInput ||
    !searchResults ||
    !backBtn ||
    !fwdBtn ||
    !resetBtn ||
    !fsBtn ||
    !stageWrap ||
    !graphUrl
  ) {
    throw new Error('Demo shell markup is incomplete')
  }

  let viewer: PoincareViewer | null = null
  let fullGraph: PoincareGraphInput | null = null
  let labelById = new Map<string, string>()
  let nodeById = new Map<string, PoincareNode>()
  let aborted = false
  let initialFocusId = initialFocus
  let themeListener: (() => void) | null = null
  let viewerOffFns: Array<() => void> = []
  let scaleSlider: { destroy(): void; sync(): void } | null = null
  let scaleUserAdjusted = false
  let preservedScale: number | null = null
  const offFns: Array<() => void> = []

  const showError = (msg: string) => {
    filterHint.hidden = true
    loading.hidden = true
    stage.hidden = true
    errEl.hidden = false
    errEl.textContent = msg
    status.textContent = msg
    root.dataset.demoError = 'true'
    delete root.dataset.demoReady
  }

  const showFilterHint = (msg: string) => {
    teardownViewer()
    filterHint.hidden = false
    filterHint.textContent = msg
    loading.hidden = true
    stage.hidden = true
    errEl.hidden = true
    status.textContent = msg
    delete root.dataset.demoReady
    delete root.dataset.demoError
  }

  const hideFilterHint = () => {
    filterHint.hidden = true
    filterHint.textContent = ''
  }

  const setStatus = (text: string) => {
    status.textContent = text
  }

  const syncHistoryButtons = (v: PoincareViewer) => {
    const h = v.getHistory()
    backBtn.disabled = h.back.length === 0
    fwdBtn.disabled = h.forward.length === 0
  }

  const renderNeighbors = (v: PoincareViewer) => {
    const hood = v.getNeighborhood()
    const { items, more } = collectNeighbors(hood)
    neighbors.replaceChildren()
    for (const item of items) {
      const li = document.createElement('li')
      const btn = document.createElement('button')
      btn.type = 'button'
      btn.textContent = item.label
      btn.addEventListener('click', () => void v.focus(item.id))
      btn.addEventListener('keydown', (ev) => {
        if (ev.key === 'Enter' || ev.key === ' ') {
          ev.preventDefault()
          void v.focus(item.id)
        }
      })
      li.append(btn)
      neighbors.append(li)
    }
    if (more > 0) {
      const li = document.createElement('li')
      li.className = 'neighbor-list__more'
      li.textContent = `+${more} more`
      neighbors.append(li)
    }
    const total = items.length + more
    neighbors.setAttribute(
      'aria-label',
      total ? `Neighbors of ${hood.focusId}` : `No mounted neighbors for ${hood.focusId}`,
    )
  }

  const updateInspector = (v: PoincareViewer) => {
    const hood = v.getNeighborhood()
    const focusNode = nodeById.get(hood.focusId)
    focusPanel.textContent = nodeMetaSummary(focusNode, labelById, slug)
    const sel = v.getSelection()
    if (sel.length === 0) {
      selectionPanel.textContent = 'None'
    } else {
      selectionPanel.textContent = sel
        .map((id) => labelById.get(id) ?? id)
        .slice(0, 8)
        .join(', ')
    }
    renderNeighbors(v)
    syncHistoryButtons(v)
  }

  const detachViewerListeners = () => {
    if (themeListener) {
      window.removeEventListener('poincare-site-theme', themeListener)
      themeListener = null
    }
    for (const off of viewerOffFns) off()
    viewerOffFns = []
  }

  const teardownViewer = () => {
    detachViewerListeners()
    scaleSlider?.destroy()
    scaleSlider = null
    if (viewer) {
      viewer.destroy()
      viewer = null
    }
    stage.replaceChildren()
  }

  const teardown = () => {
    for (const off of offFns) off()
    offFns.length = 0
    teardownViewer()
  }

  let searchInputListener: (() => void) | null = null
  const wireSearchOnce = () => {
    if (searchInputListener) return
    searchInputListener = () => {
      const q = searchInput.value.trim().toLowerCase()
      searchResults.replaceChildren()
      if (q.length < 2) {
        searchResults.hidden = true
        return
      }
      const matches = [...labelById.entries()]
        .filter(([id, label]) => id.toLowerCase().includes(q) || label.toLowerCase().includes(q))
        .slice(0, 12)
      for (const [id, label] of matches) {
        const li = document.createElement('li')
        const btn = document.createElement('button')
        btn.type = 'button'
        btn.textContent = `${label} (${id})`
        btn.addEventListener('click', () => {
          searchResults.hidden = true
          searchInput.value = label
          void viewer?.focus(id)
        })
        li.append(btn)
        searchResults.append(li)
      }
      searchResults.hidden = matches.length === 0
    }
    searchInput.addEventListener('input', searchInputListener)
    offFns.push(() => {
      if (searchInputListener) {
        searchInput.removeEventListener('input', searchInputListener)
        searchInputListener = null
      }
    })
  }

  const stageEl = stage

  async function createViewer(
    graph: PoincareGraphInput,
    focusId: string,
    activeSessionRoot: string,
  ): Promise<PoincareViewer> {
    const [{ PoincareViewer: Viewer }, _css] = await Promise.all([
      import('@digitilius/poincare'),
      import('@digitilius/poincare/style.css'),
    ])
    if (aborted) throw new Error('aborted')

    detachViewerListeners()

    labelById = new Map(graph.nodes.map((n) => [n.id, n.label]))
    nodeById = new Map(graph.nodes.map((n) => [n.id, n]))

    const hubsMode: 'show' | 'hide' =
      slug === 'code-explorer'
        ? root.querySelector<HTMLInputElement>('[data-spring-hubs]')?.checked
          ? 'show'
          : 'hide'
        : 'show'

    const { width, height } = measureStage(stageEl)
    const mount: { sessionRootId: string; hubPolicy?: typeof springH4HubPolicy; restrictToSessionComponent?: boolean } =
      { sessionRootId: activeSessionRoot }
    if (slug === 'code-explorer') mount.hubPolicy = springH4HubPolicy
    if (restrict) mount.restrictToSessionComponent = true

    const view =
      slug === 'tree-of-life'
        ? { edges: 'tree' as const, labels: 'priority' as const, nodes: 'all' as const, hubs: hubsMode }
        : { edges: 'focus' as const, labels: 'priority' as const, nodes: 'all' as const, hubs: hubsMode }

    const v = new Viewer({
      container: stageEl,
      graph,
      initialFocus: focusId,
      mount,
      view,
      theme: mapSiteThemeToViewer(getSiteTheme()),
      style: slug === 'tree-of-life' ? treeOfLifeBaseStyle : undefined,
      width,
      height,
    })

    await v.ready
    if (aborted) {
      v.destroy()
      throw new Error('aborted')
    }

    if (slug === 'code-explorer') {
      v.setNodeStyle(springNodeStyle)
      v.setEdgeStyle(springEdgeStyle)
    }
    if (slug === 'tree-of-life') {
      v.setNodeStyle((node) => ({
        fill: cladeColor(cladeOf(node)),
        shape: 'circle',
        stroke: cladeColor(cladeOf(node)),
      }))
    }
    if (slug === 'formula-1') {
      v.setNodeStyle(formula1NodeStyle)
      v.setEdgeStyle(formula1EdgeStyle)
    }
    if (slug === 'ai-models') {
      v.updateStyle(aiModelsViewerStyle())
      v.setNodeStyle(aiModelsNodeStyle)
      v.setEdgeStyle(aiModelsEdgeStyle)
      v.setLabelFormatter(aiModelsLabelFormatter)
    }

    viewerOffFns.push(v.on('focusChanged', () => updateInspector(v)))
    viewerOffFns.push(v.on('neighborhoodChanged', () => updateInspector(v)))
    viewerOffFns.push(v.on('selectionChange', () => updateInspector(v)))
    viewerOffFns.push(v.on('historyChanged', () => syncHistoryButtons(v)))
    viewerOffFns.push(v.on('error', ({ error }) => setStatus(`Error: ${error.message}`)))

    const onTheme = () => {
      v.setTheme(mapSiteThemeToViewer(getSiteTheme()))
      if (slug === 'ai-models') {
        v.updateStyle(aiModelsViewerStyle())
        v.refreshStyles()
      }
    }
    themeListener = onTheme
    window.addEventListener('poincare-site-theme', onTheme)

    const { mountScaleSlider } = await import('./scale-slider')
    scaleSlider?.destroy()
    scaleSlider = mountScaleSlider(stageWrap!, v)

    if (slug === 'formula-1' || slug === 'ai-models') {
      const sliderRoot = stageWrap!.querySelector('[data-poincare-scale-slider]')
      const markAdjusted = () => {
        scaleUserAdjusted = true
      }
      sliderRoot?.querySelectorAll('button, input[type="range"]').forEach((el) => {
        el.addEventListener('pointerdown', markAdjusted)
        el.addEventListener('input', markAdjusted)
      })
      stageEl.addEventListener('wheel', markAdjusted, { passive: true })
      offFns.push(() => stageEl.removeEventListener('wheel', markAdjusted))
      if (scaleUserAdjusted && preservedScale != null) {
        await v.setScale(preservedScale, { animate: false })
        scaleSlider.sync()
      }
    }

    wireSearchOnce()
    updateInspector(v)
    return v
  }

  const mountGraph = async (graph: PoincareGraphInput, focusId: string, preferredSessionRoot: string) => {
    const preflight = viewerPreflight(graph, slug)
    if (!preflight.ok) {
      showFilterHint(preflight.message)
      return
    }
    hideFilterHint()
    if ((slug === 'formula-1' || slug === 'ai-models') && viewer && scaleUserAdjusted) {
      preservedScale = viewer.getScale()
    }
    teardownViewer()
    errEl.hidden = true
    loading.hidden = false
    stage.hidden = true
    setStatus('Mounting viewer…')
    try {
      const activeSessionRoot = resolveSessionRoot(graph, preferredSessionRoot, focusId)
      const focus = pickFocusId(graph, focusId, activeSessionRoot)
      viewer = await createViewer(graph, focus, activeSessionRoot)
      loading.hidden = true
      stage.hidden = false
      root.dataset.demoReady = 'true'
      delete root.dataset.demoError
      setStatus('Live — click nodes to navigate.')
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e)
      showError(`Could not mount viewer: ${msg}`)
    }
  }

  const pageHide = () => teardown()
  const swap = () => teardown()
  window.addEventListener('pagehide', pageHide)
  document.addEventListener('astro:before-swap', swap)
  offFns.push(() => window.removeEventListener('pagehide', pageHide))
  offFns.push(() => document.removeEventListener('astro:before-swap', swap))

  const onBack = () => void viewer?.back()
  const onFwd = () => void viewer?.forward()
  const onReset = () => void viewer?.focus(initialFocusId)
  backBtn.addEventListener('click', onBack)
  fwdBtn.addEventListener('click', onFwd)
  resetBtn.addEventListener('click', onReset)
  offFns.push(() => {
    backBtn.removeEventListener('click', onBack)
    fwdBtn.removeEventListener('click', onFwd)
    resetBtn.removeEventListener('click', onReset)
  })

  fsBtn.addEventListener('click', async () => {
    try {
      if (!document.fullscreenElement) await root.requestFullscreen()
      else await document.exitFullscreen()
    } catch {
      /* ignore */
    }
  })

  try {
    setStatus('Loading graph…')
    const res = await fetch(graphUrl)
    if (!res.ok) throw new Error(`Graph fetch failed (${res.status})`)
    fullGraph = (await res.json()) as PoincareGraphInput
    initialFocusId = initialFocus
    if (!fullGraph.nodes.some((n) => n.id === initialFocusId)) {
      initialFocusId = fullGraph.nodes[0]?.id ?? initialFocusId
    }
    await mountGraph(fullGraph, initialFocusId, sessionRoot)

    if (slug === 'tree-of-life') {
      const sz = root.querySelector<HTMLInputElement>('[data-tol-semantic]')
      sz?.addEventListener('change', () => {
        viewer?.updateStyle({ semanticZoom: { enabled: sz.checked } })
      })
    }

    if (slug === 'code-explorer') {
      const hubs = root.querySelector<HTMLInputElement>('[data-spring-hubs]')
      hubs?.addEventListener('change', () => {
        void viewer?.setOptions({ hubs: hubs.checked ? 'show' : 'hide' })
      })
    }

    if (slug === 'formula-1' && fullGraph) {
      const readF1Options = () => ({
        drivers: root.querySelector<HTMLInputElement>('[data-f1-type="driver"]')?.checked ?? true,
        constructors:
          root.querySelector<HTMLInputElement>('[data-f1-type="constructor"]')?.checked ?? true,
        became: root.querySelector<HTMLInputElement>('[data-f1-layer="became"]')?.checked ?? true,
        teammates: root.querySelector<HTMLInputElement>('[data-f1-layer="teammate"]')?.checked ?? false,
        era: (root.querySelector<HTMLSelectElement>('[data-f1-era]')?.value ??
          'all') as Formula1EraId,
      })

      const remountF1 = async () => {
        const opts = readF1Options()
        if (!opts.drivers && !opts.constructors) {
          showFilterHint('Select at least one entity type.')
          return
        }
        const filtered = filterFormula1Graph(fullGraph!, opts)
        const currentFocus = viewer?.getNeighborhood().focusId
        const focus = pickFormula1Focus(filtered, currentFocus)
        const sessionForFilter = resolveSessionRoot(filtered, focus, focus)
        await mountGraph(filtered, focus, sessionForFilter)
      }

      for (const el of [
        ...root.querySelectorAll<HTMLInputElement>('[data-f1-type]'),
        ...root.querySelectorAll<HTMLInputElement>('[data-f1-layer]'),
      ]) {
        el.addEventListener('change', () => void remountF1())
      }
      root.querySelector<HTMLSelectElement>('[data-f1-era]')?.addEventListener('change', () => void remountF1())
    }

    if (slug === 'ai-models' && fullGraph) {
      const readAiOptions = (): AiModelsFilterOptions => {
        const weightRaw =
          root.querySelector<HTMLInputElement>('[data-ai-weight]:checked')?.dataset.aiWeight ?? 'all'
        const weight = weightRaw as AiModelsWeightFilter
        return {
          weight,
          reasoning: root.querySelector<HTMLInputElement>('[data-ai-cap="reasoning"]')?.checked ?? true,
          vision: root.querySelector<HTMLInputElement>('[data-ai-cap="vision"]')?.checked ?? true,
          audio: root.querySelector<HTMLInputElement>('[data-ai-cap="audio"]')?.checked ?? true,
          video: root.querySelector<HTMLInputElement>('[data-ai-cap="video"]')?.checked ?? true,
          context1m: root.querySelector<HTMLInputElement>('[data-ai-cap="context1m"]')?.checked ?? true,
        }
      }

      const remountAi = async () => {
        const opts = readAiOptions()
        const result = filterAiModelsGraph(fullGraph!, opts)
        if (!result.canRemount) {
          showFilterHint(result.hint ?? AI_MODELS_FILTER_HINT)
          return
        }
        const currentFocus = viewer?.getNeighborhood().focusId
        const focus = pickAiModelsFocus(result.graph, currentFocus)
        const sessionForFilter = resolveSessionRoot(result.graph, focus, focus)
        await mountGraph(result.graph, focus, sessionForFilter)
        if (result.statusNote) setStatus(result.statusNote)
      }

      for (const el of root.querySelectorAll<HTMLInputElement>('[data-ai-weight]')) {
        el.addEventListener('change', () => void remountAi())
      }
      for (const el of root.querySelectorAll<HTMLInputElement>('[data-ai-cap]')) {
        el.addEventListener('change', () => void remountAi())
      }
    }

    if (slug === 'movie-universe' && fullGraph) {
      const typeBoxes = [...root.querySelectorAll<HTMLInputElement>('[data-movie-type]')]
      const remountFiltered = async () => {
        const types = {
          movie: root.querySelector<HTMLInputElement>('[data-movie-type="movie"]')?.checked ?? true,
          actor: root.querySelector<HTMLInputElement>('[data-movie-type="actor"]')?.checked ?? true,
          director: root.querySelector<HTMLInputElement>('[data-movie-type="director"]')?.checked ?? true,
        }
        if (!types.movie && !types.actor && !types.director) {
          showFilterHint('Select at least one entity type.')
          return
        }
        const filtered = filterMovieGraph(fullGraph!, types)
        if (filtered.nodes.length === 0) {
          showFilterHint(MOVIE_FILTER_EMPTY_MSG)
          return
        }
        const sessionForFilter = resolveSessionRoot(filtered, initialFocusId, initialFocusId)
        await mountGraph(filtered, initialFocusId, sessionForFilter)
      }
      for (const box of typeBoxes) {
        box.addEventListener('change', () => void remountFiltered())
      }
    }
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e)
    showError(`Could not mount demo: ${msg}`)
  }

  return {
    destroy() {
      aborted = true
      teardown()
    },
  }
}