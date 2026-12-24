import { getSiteTheme, mapSiteThemeToViewer } from './theme-init'
import { buildPlaygroundInitSnippet } from '../lib/playground-snippet'
import {
  getPresetById,
  type PlaygroundPreset,
  type PlaygroundPresetId,
} from '../lib/playground-presets'
import { parseAndValidateGraph, parseGraphText, validateUploadedGraph } from '../lib/validate-upload'
import { formula1EdgeStyle, formula1NodeStyle } from '../lib/formula-1-style'
import {
  aiModelsEdgeStyle,
  aiModelsLabelFormatter,
  aiModelsNodeStyle,
  aiModelsViewerStyle,
} from '../lib/ai-models-style'
import { springEdgeStyle, springNodeStyle } from '../lib/spring-styling'
import type { PoincareHubPolicy } from '@digitilius/poincare'
import type {
  NodeShape,
  PoincareGraphInput,
  PoincareNeighborhood,
  PoincareThemeName,
  PoincareViewOptions,
  PoincareViewer,
} from '@digitilius/poincare'

export type PlaygroundHandle = { destroy: () => void }

const NEIGHBOR_LIMIT = 40
const STAGE_MIN_WIDTH_PX = 450

function collectNeighbors(n: PoincareNeighborhood) {
  const seen = new Set<string>()
  const out: Array<{ id: string; label: string }> = []
  for (const bucket of [...n.incoming, ...n.outgoing, ...n.both, ...n.undirected]) {
    if (!bucket.mounted || seen.has(bucket.id)) continue
    seen.add(bucket.id)
    out.push({ id: bucket.id, label: bucket.label })
  }
  const sorted = out.sort((a, b) => a.label.localeCompare(b.label))
  return {
    items: sorted.slice(0, NEIGHBOR_LIMIT),
    more: Math.max(0, sorted.length - NEIGHBOR_LIMIT),
  }
}

function measureStage(stage: HTMLElement) {
  const disk = stage.closest('[data-stage-disk]') as HTMLElement | null
  const width = Math.max(
    STAGE_MIN_WIDTH_PX,
    Math.floor((disk?.clientWidth ?? stage.clientWidth) || STAGE_MIN_WIDTH_PX),
  )
  const height = Math.max(400, Math.floor(width * 0.92))
  return { width, height }
}

function buildHubPolicy(degree: number, springLang: boolean): PoincareHubPolicy {
  return {
    isHub({ node, undirectedDegree }) {
      if (springLang && node.id.startsWith('org.springframework.lang.')) return true
      return undirectedDegree >= degree
    },
  }
}

function pickFocus(graph: PoincareGraphInput, preferred: string): string {
  const ids = new Set(graph.nodes.map((n) => n.id))
  if (ids.has(preferred)) return preferred
  return graph.nodes[0]?.id ?? preferred
}

export async function mountPlayground(root: HTMLElement): Promise<PlaygroundHandle> {
  const presetSelect = root.querySelector<HTMLSelectElement>('[data-preset-select]')!
  const presetHint = root.querySelector<HTMLElement>('[data-preset-hint]')!
  const fileInput = root.querySelector<HTMLInputElement>('[data-file-input]')!
  const graphTextarea = root.querySelector<HTMLTextAreaElement>('[data-graph-textarea]')!
  const graphError = root.querySelector<HTMLElement>('[data-graph-error]')!
  const applyGraphBtn = root.querySelector<HTMLButtonElement>('[data-apply-graph]')!

  const themeSelect = root.querySelector<HTMLSelectElement>('[data-theme-select]')!
  const optEdges = root.querySelector<HTMLSelectElement>('[data-opt-edges]')!
  const optLabels = root.querySelector<HTMLSelectElement>('[data-opt-labels]')!
  const optNodes = root.querySelector<HTMLSelectElement>('[data-opt-nodes]')!
  const optHubs = root.querySelector<HTMLSelectElement>('[data-opt-hubs]')!

  const hubDegree = root.querySelector<HTMLInputElement>('[data-hub-degree]')!
  const hubDegreeOut = root.querySelector<HTMLOutputElement>('[data-hub-degree-out]')!
  const springLangWrap = root.querySelector<HTMLElement>('[data-spring-lang-wrap]')!
  const springLangHubs = root.querySelector<HTMLInputElement>('[data-spring-lang-hubs]')!
  const applyHubBtn = root.querySelector<HTMLButtonElement>('[data-apply-hub-policy]')!

  const styleShape = root.querySelector<HTMLSelectElement>('[data-style-shape]')!
  const styleNodeFill = root.querySelector<HTMLInputElement>('[data-style-node-fill]')!
  const styleEdgeColor = root.querySelector<HTMLInputElement>('[data-style-edge-color]')!
  const styleSemantic = root.querySelector<HTMLInputElement>('[data-style-semantic]')!
  const resetStyleBtn = root.querySelector<HTMLButtonElement>('[data-reset-style]')!
  const styleJson = root.querySelector<HTMLTextAreaElement>('[data-style-json]')!
  const exportStyleBtn = root.querySelector<HTMLButtonElement>('[data-export-style]')!
  const importStyleBtn = root.querySelector<HTMLButtonElement>('[data-import-style]')!
  const styleError = root.querySelector<HTMLElement>('[data-style-error]')!

  const stage = root.querySelector<HTMLElement>('[data-stage]')!
  const stageWrap = root.querySelector<HTMLElement>('[data-stage-wrap]')!
  const loading = root.querySelector<HTMLElement>('[data-loading]')!
  const viewerError = root.querySelector<HTMLElement>('[data-viewer-error]')!
  const status = root.querySelector<HTMLElement>('[data-status]')!
  const searchInput = root.querySelector<HTMLInputElement>('[data-search-input]')!
  const searchResults = root.querySelector<HTMLUListElement>('[data-search-results]')!
  const backBtn = root.querySelector<HTMLButtonElement>('[data-history-back]')!
  const fwdBtn = root.querySelector<HTMLButtonElement>('[data-history-forward]')!
  const resetFocusBtn = root.querySelector<HTMLButtonElement>('[data-reset-focus]')!
  const focusPanel = root.querySelector<HTMLElement>('[data-focus-panel]')!
  const diagnosticsPanel = root.querySelector<HTMLElement>('[data-diagnostics]')!
  const neighbors = root.querySelector<HTMLUListElement>('[data-neighbor-list]')!
  const initSnippet = root.querySelector<HTMLElement>('[data-init-snippet]')!
  const copySnippetBtn = root.querySelector<HTMLButtonElement>('[data-copy-snippet]')!
  const copyHint = root.querySelector<HTMLElement>('[data-copy-hint]')!

  let viewer: PoincareViewer | null = null
  let aborted = false
  let labelById = new Map<string, string>()
  let mountFocusId = 'info-space'
  let sessionRootId = 'info-space'
  let restrictComponent = false
  let useSpringPackageStyles = false
  let useFormula1Styles = false
  let useAiModelsStyles = false
  const graphCache = new Map<string, PoincareGraphInput>()
  let currentGraph: PoincareGraphInput | null = null
  let hubDegreeValue = 150
  let springLangEnabled = false
  let scaleSlider: { destroy(): void; sync(): void } | null = null
  const offFns: Array<() => void> = []

  const readView = (): PoincareViewOptions => ({
    edges: optEdges.value as PoincareViewOptions['edges'],
    labels: optLabels.value as PoincareViewOptions['labels'],
    nodes: optNodes.value as PoincareViewOptions['nodes'],
    hubs: optHubs.value as PoincareViewOptions['hubs'],
  })

  const readTheme = (): PoincareThemeName => themeSelect.value as PoincareThemeName

  const readViewerTheme = (): PoincareThemeName => {
    if (useAiModelsStyles) return mapSiteThemeToViewer(getSiteTheme())
    return readTheme()
  }

  const showGraphError = (msg: string | null) => {
    if (!msg) {
      graphError.hidden = true
      graphError.textContent = ''
      return
    }
    graphError.hidden = false
    graphError.textContent = msg
  }

  const showStyleError = (msg: string | null) => {
    if (!msg) {
      styleError.hidden = true
      styleError.textContent = ''
      return
    }
    styleError.hidden = false
    styleError.textContent = msg
  }

  const setStatus = (text: string) => {
    status.textContent = text
  }

  const updateSnippet = () => {
    const snippet = buildPlaygroundInitSnippet({
      theme: readViewerTheme(),
      view: readView(),
      initialFocus: mountFocusId,
      sessionRootId,
      hubDegreeThreshold: hubDegreeValue,
      includeSpringHubLang: springLangEnabled,
      nodeShape: styleShape.value as NodeShape,
      nodeFill: styleNodeFill.value,
      edgeColor: styleEdgeColor.value,
      semanticZoomEnabled: styleSemantic.checked,
      restrictToSessionComponent: restrictComponent,
    })
    initSnippet.textContent = snippet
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
      li.append(btn)
      neighbors.append(li)
    }
    if (more > 0) {
      const li = document.createElement('li')
      li.className = 'neighbor-list__more'
      li.textContent = `+${more} more`
      neighbors.append(li)
    }
  }

  const updateInspector = (v: PoincareViewer) => {
    const hood = v.getNeighborhood()
    const label = labelById.get(hood.focusId) ?? hood.focusId
    focusPanel.textContent = `${label}\n${hood.focusId}`
    const d = v.getDiagnostics()
    diagnosticsPanel.textContent = [
      `rebuildCount: ${d.rebuildCount}`,
      `styleEpoch: ${d.styleEpoch}`,
      `focusId: ${d.focusId}`,
      `selection: ${v.getSelection().length}`,
    ].join('\n')
    renderNeighbors(v)
    syncHistoryButtons(v)
    updateSnippet()
  }

  const applyLiveStyle = () => {
    if (!viewer) return
    viewer.updateStyle({
      nodes: {
        shape: styleShape.value as NodeShape,
        fill: styleNodeFill.value,
        strokeWidth: 0.002,
      },
      edges: {
        stroke: styleEdgeColor.value,
        width: 0.006,
      },
      semanticZoom: { enabled: styleSemantic.checked },
    })
    updateSnippet()
  }

  const teardownViewer = () => {
    scaleSlider?.destroy()
    scaleSlider = null
    if (viewer) {
      viewer.destroy()
      viewer = null
    }
    stage.replaceChildren()
    delete root.dataset.playgroundReady
  }

  const teardown = () => {
    for (const off of offFns) off()
    offFns.length = 0
    teardownViewer()
  }

  async function createViewer(graph: PoincareGraphInput, focusId: string): Promise<PoincareViewer> {
    const [{ PoincareViewer: Viewer }, _css] = await Promise.all([
      import('@digitilius/poincare'),
      import('@digitilius/poincare/style.css'),
    ])
    if (aborted) throw new Error('aborted')

    labelById = new Map(graph.nodes.map((n) => [n.id, n.label]))
    const { width, height } = measureStage(stage)
    const mount: {
      sessionRootId: string
      hubPolicy: PoincareHubPolicy
      restrictToSessionComponent?: boolean
    } = {
      sessionRootId,
      hubPolicy: buildHubPolicy(hubDegreeValue, springLangEnabled),
    }
    if (restrictComponent) mount.restrictToSessionComponent = true

    const v = new Viewer({
      container: stage,
      graph,
      initialFocus: focusId,
      mount,
      view: readView(),
      theme: readViewerTheme(),
      width,
      height,
    })

    await v.ready
    if (aborted) {
      v.destroy()
      throw new Error('aborted')
    }

    applyLiveStyle()
    if (useSpringPackageStyles) {
      v.setNodeStyle(springNodeStyle)
      v.setEdgeStyle(springEdgeStyle)
    }
    if (useFormula1Styles) {
      v.setNodeStyle(formula1NodeStyle)
      v.setEdgeStyle(formula1EdgeStyle)
    }
    if (useAiModelsStyles) {
      v.updateStyle(aiModelsViewerStyle())
      v.setNodeStyle(aiModelsNodeStyle)
      v.setEdgeStyle(aiModelsEdgeStyle)
      v.setLabelFormatter(aiModelsLabelFormatter)
    }

    v.on('focusChanged', () => updateInspector(v))
    v.on('neighborhoodChanged', () => updateInspector(v))
    v.on('historyChanged', () => syncHistoryButtons(v))
    v.on('optionsChanged', () => updateSnippet())
    v.on('error', ({ error }) => setStatus(`Viewer error: ${error.message}`))

    const onSiteTheme = () => {
      const mapped = mapSiteThemeToViewer(getSiteTheme())
      v.setTheme(useAiModelsStyles ? mapped : readTheme())
      if (useAiModelsStyles) {
        themeSelect.value = mapped
        v.updateStyle(aiModelsViewerStyle())
        v.refreshStyles()
      }
    }
    window.addEventListener('poincare-site-theme', onSiteTheme)
    offFns.push(() => window.removeEventListener('poincare-site-theme', onSiteTheme))

    const { mountScaleSlider } = await import('./scale-slider')
    scaleSlider?.destroy()
    scaleSlider = mountScaleSlider(stageWrap, v)

    updateInspector(v)
    return v
  }

  const showViewerError = (msg: string) => {
    loading.hidden = true
    stage.hidden = true
    viewerError.hidden = false
    viewerError.textContent = msg
    setStatus(msg)
    delete root.dataset.playgroundReady
  }

  const hideViewerError = () => {
    viewerError.hidden = true
    viewerError.textContent = ''
  }

  async function mountGraph(graph: PoincareGraphInput, preferredFocus: string) {
    const focus = pickFocus(graph, preferredFocus)
    const validated = validateUploadedGraph(graph, focus)
    if (!validated.ok) {
      showGraphError(validated.error)
      return
    }
    showGraphError(null)
    hideViewerError()
    teardownViewer()
    loading.hidden = false
    stage.hidden = true
    setStatus('Mounting viewer…')
    try {
      mountFocusId = focus
      currentGraph = validated.graph
      viewer = await createViewer(validated.graph, focus)
      loading.hidden = true
      stage.hidden = false
      root.dataset.playgroundReady = 'true'
      setStatus('Live — click nodes or search to navigate.')
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e)
      showViewerError(`Could not mount viewer: ${msg}`)
    }
  }

  async function loadPresetGraph(preset: PlaygroundPreset): Promise<PoincareGraphInput> {
    const cached = graphCache.get(preset.graphPath)
    if (cached) return cached
    const res = await fetch(preset.graphPath)
    if (!res.ok) throw new Error(`Could not load ${preset.label} (${res.status})`)
    const raw = (await res.json()) as PoincareGraphInput
    const validated = validateUploadedGraph(raw, preset.initialFocus)
    if (!validated.ok) throw new Error(validated.error)
    graphCache.set(preset.graphPath, validated.graph)
    return validated.graph
  }

  function applyPresetUi(preset: PlaygroundPreset) {
    sessionRootId = preset.sessionRootId
    restrictComponent = Boolean(preset.restrictToSessionComponent)
    useSpringPackageStyles = Boolean(preset.springPackageStyles)
    useFormula1Styles = Boolean(preset.formula1Styles)
    useAiModelsStyles = Boolean(preset.aiModelsStyles)
    if (preset.aiModelsStyles) {
      themeSelect.value = mapSiteThemeToViewer(getSiteTheme())
    }
    hubDegreeValue = preset.defaultHubDegree
    hubDegree.value = String(preset.defaultHubDegree)
    hubDegreeOut.textContent = String(preset.defaultHubDegree)
    springLangEnabled = Boolean(preset.springHubLang)
    springLangWrap.hidden = !preset.springHubLang
    if (preset.large) {
      presetHint.hidden = false
      presetHint.textContent =
        'Large dataset — fetched only when you select this preset (~2.7 MB). Nothing loads until you choose it.'
    } else {
      presetHint.hidden = true
      presetHint.textContent = ''
    }
    updateSnippet()
  }

  async function loadFromPreset(presetId: PlaygroundPresetId) {
    const preset = getPresetById(presetId)
    if (!preset) return
    applyPresetUi(preset)
    setStatus(`Loading ${preset.label}…`)
    hideViewerError()
    try {
      const graph = await loadPresetGraph(preset)
      if (aborted) return
      await mountGraph(graph, preset.initialFocus)
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e)
      showViewerError(msg)
    }
  }

  const wireSearch = () => {
    const onInput = () => {
      const q = searchInput.value.trim().toLowerCase()
      searchResults.replaceChildren()
      if (q.length < 2 || !currentGraph) {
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
    searchInput.addEventListener('input', onInput)
    offFns.push(() => searchInput.removeEventListener('input', onInput))
  }

  const onPresetChange = () => {
    const id = presetSelect.value as PlaygroundPresetId
    void loadFromPreset(id)
  }
  presetSelect.addEventListener('change', onPresetChange)
  offFns.push(() => presetSelect.removeEventListener('change', onPresetChange))

  const onHubInput = () => {
    hubDegreeValue = Number(hubDegree.value)
    hubDegreeOut.textContent = String(hubDegreeValue)
    updateSnippet()
  }
  hubDegree.addEventListener('input', onHubInput)
  offFns.push(() => hubDegree.removeEventListener('input', onHubInput))

  const onSpringLang = () => {
    springLangEnabled = springLangHubs.checked
    updateSnippet()
  }
  springLangHubs.addEventListener('change', onSpringLang)
  offFns.push(() => springLangHubs.removeEventListener('change', onSpringLang))

  const onApplyHub = () => {
    if (!currentGraph) return
    void mountGraph(currentGraph, mountFocusId)
  }
  applyHubBtn.addEventListener('click', onApplyHub)
  offFns.push(() => applyHubBtn.removeEventListener('click', onApplyHub))

  const onApplyGraph = () => {
    const result = parseAndValidateGraph(graphTextarea.value, undefined)
    if (!result.ok) {
      showGraphError(result.error)
      return
    }
    const focus = result.graph.nodes[0]?.id ?? mountFocusId
    sessionRootId = focus
    restrictComponent = false
    useSpringPackageStyles = false
    useFormula1Styles = false
    useAiModelsStyles = false
    springLangWrap.hidden = true
    springLangEnabled = false
    showGraphError(null)
    void mountGraph(result.graph, focus)
  }
  applyGraphBtn.addEventListener('click', onApplyGraph)
  offFns.push(() => applyGraphBtn.removeEventListener('click', onApplyGraph))

  const onFile = () => {
    const file = fileInput.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => {
      const text = String(reader.result ?? '')
      graphTextarea.value = text
      const parsed = parseGraphText(text)
      if (!parsed.ok) {
        showGraphError(parsed.error)
        return
      }
      const focus = parsed.graph.nodes[0]?.id ?? mountFocusId
      const validated = validateUploadedGraph(parsed.graph, focus)
      if (!validated.ok) {
        showGraphError(validated.error)
        return
      }
      sessionRootId = focus
      restrictComponent = false
      useSpringPackageStyles = false
      useFormula1Styles = false
      useAiModelsStyles = false
      springLangWrap.hidden = true
      springLangEnabled = false
      showGraphError(null)
      void mountGraph(validated.graph, focus)
    }
    reader.readAsText(file)
  }
  fileInput.addEventListener('change', onFile)
  offFns.push(() => fileInput.removeEventListener('change', onFile))

  const onViewChange = () => {
    void viewer?.setOptions(readView())
    updateSnippet()
  }
  for (const el of [optEdges, optLabels, optNodes, optHubs]) {
    el.addEventListener('change', onViewChange)
    offFns.push(() => el.removeEventListener('change', onViewChange))
  }

  const onThemeChange = () => {
    if (useAiModelsStyles) return
    viewer?.setTheme(readTheme())
    updateSnippet()
  }
  themeSelect.addEventListener('change', onThemeChange)
  offFns.push(() => themeSelect.removeEventListener('change', onThemeChange))

  for (const el of [styleShape, styleNodeFill, styleEdgeColor, styleSemantic]) {
    el.addEventListener('input', applyLiveStyle)
    el.addEventListener('change', applyLiveStyle)
    offFns.push(() => {
      el.removeEventListener('input', applyLiveStyle)
      el.removeEventListener('change', applyLiveStyle)
    })
  }

  const onResetStyle = () => {
    viewer?.resetStyle()
    styleShape.value = 'circle'
    styleNodeFill.value = '#4dabf7'
    styleEdgeColor.value = '#868e96'
    styleSemantic.checked = true
    if (viewer) styleJson.value = viewer.exportStyle()
    applyLiveStyle()
    showStyleError(null)
  }
  resetStyleBtn.addEventListener('click', onResetStyle)
  offFns.push(() => resetStyleBtn.removeEventListener('click', onResetStyle))

  const onExportStyle = () => {
    if (!viewer) return
    const json = viewer.exportStyle()
    styleJson.value = json
    try {
      const blob = new Blob([json], { type: 'application/json' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = 'poincare-style.json'
      a.click()
      URL.revokeObjectURL(url)
    } catch {
      /* download optional */
    }
    showStyleError(null)
  }
  exportStyleBtn.addEventListener('click', onExportStyle)
  offFns.push(() => exportStyleBtn.removeEventListener('click', onExportStyle))

  const onImportStyle = () => {
    if (!viewer) return
    const text = styleJson.value.trim()
    if (!text) {
      showStyleError('Paste style JSON before importing.')
      return
    }
    try {
      viewer.importStyle(text)
      styleJson.value = viewer.exportStyle()
      showStyleError(null)
      updateSnippet()
    } catch (e) {
      showStyleError(e instanceof Error ? e.message : String(e))
    }
  }
  importStyleBtn.addEventListener('click', onImportStyle)
  offFns.push(() => importStyleBtn.removeEventListener('click', onImportStyle))

  const onCopySnippet = async () => {
    const text = initSnippet.textContent ?? ''
    try {
      await navigator.clipboard.writeText(text)
      copyHint.hidden = false
      window.setTimeout(() => {
        copyHint.hidden = true
      }, 2000)
    } catch {
      copyHint.textContent = 'Copy failed — select the snippet manually.'
      copyHint.hidden = false
    }
  }
  copySnippetBtn.addEventListener('click', () => void onCopySnippet())
  offFns.push(() => copySnippetBtn.removeEventListener('click', onCopySnippet))

  const onBack = () => void viewer?.back()
  const onFwd = () => void viewer?.forward()
  const onResetFocus = () => void viewer?.focus(mountFocusId)
  backBtn.addEventListener('click', onBack)
  fwdBtn.addEventListener('click', onFwd)
  resetFocusBtn.addEventListener('click', onResetFocus)
  offFns.push(() => {
    backBtn.removeEventListener('click', onBack)
    fwdBtn.removeEventListener('click', onFwd)
    resetFocusBtn.removeEventListener('click', onResetFocus)
  })

  const pageHide = () => teardown()
  const swap = () => teardown()
  window.addEventListener('pagehide', pageHide)
  document.addEventListener('astro:before-swap', swap)
  offFns.push(() => window.removeEventListener('pagehide', pageHide))
  offFns.push(() => document.removeEventListener('astro:before-swap', swap))

  wireSearch()
  updateSnippet()

  const defaultPreset = (root.dataset.defaultPreset ?? 'hero') as PlaygroundPresetId
  presetSelect.value = defaultPreset
  await loadFromPreset(defaultPreset)

  return {
    destroy() {
      aborted = true
      teardown()
    },
  }
}