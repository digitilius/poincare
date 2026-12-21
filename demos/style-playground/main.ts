import '@digitilius/poincare/style.css'
import {
  PoincareViewer,
  type PoincareGraphInput,
  type NodeShape,
  type PoincareThemeName,
  type SemanticZoomMetric,
} from '@digitilius/poincare'
import { convertSpringGraph } from './convert-graph.js'
import hierarchyGraph from '../../fixtures/hierarchy.json'
import conceptGraph from '../concept-graph/graph.json'

const SPRING_ROOT = 'org.springframework.context.support.AbstractApplicationContext'

declare global {
  interface Window {
    stylePlayground: {
      viewer: PoincareViewer
      switchDataset: (name: string) => Promise<void>
      getTelemetry: () => { rebuildCount: number; styleEpoch: number; focusId: string; selection: number }
      exportJson: () => string
      importJson: (json: string) => void
    }
  }
}

type DatasetId = 'hierarchy' | 'concept-graph' | 'spring'

const stage = document.getElementById('stage')!
let viewer: PoincareViewer | null = null
let springCache: PoincareGraphInput | null = null
let mountGeneration = 0

async function loadGraph(id: DatasetId): Promise<{ graph: PoincareGraphInput; focus: string; root: string }> {
  if (id === 'hierarchy') {
    const g = hierarchyGraph as PoincareGraphInput
    return { graph: g, focus: 'root', root: 'root' }
  }
  if (id === 'concept-graph') {
    const g = conceptGraph as PoincareGraphInput
    return { graph: g, focus: 'a', root: 'a' }
  }
  if (!springCache) {
    const raw = await fetch('/data.graph.json').then((r) => r.json())
    springCache = convertSpringGraph(raw)
  }
  return { graph: springCache, focus: SPRING_ROOT, root: SPRING_ROOT }
}

function hexFromColorInput(el: HTMLInputElement, fallback: string): string {
  return el.value || fallback
}

function readControls() {
  const g = (id: string) => document.getElementById(id) as HTMLInputElement | HTMLSelectElement
  return {
    theme: g('theme').value as PoincareThemeName,
    disk: {
      background: hexFromColorInput(g('disk-bg') as HTMLInputElement, '#ffffff'),
      borderColor: hexFromColorInput(g('disk-border') as HTMLInputElement, '#333333'),
      borderWidth: Number((g('disk-border-width') as HTMLInputElement).value),
      borderVisible: (g('disk-border-visible') as HTMLInputElement).checked,
    },
    nodes: {
      shape: g('node-shape').value as NodeShape,
      radius: Number((g('node-radius') as HTMLInputElement).value),
      fill: hexFromColorInput(g('node-fill') as HTMLInputElement, '#4dabf7'),
      stroke: hexFromColorInput(g('node-stroke') as HTMLInputElement, '#212529'),
      opacity: Number((g('node-opacity') as HTMLInputElement).value),
      haloWidth: Number((g('node-halo') as HTMLInputElement).value),
    },
    edges: {
      stroke: hexFromColorInput(g('edge-stroke') as HTMLInputElement, '#868e96'),
      width: Number((g('edge-width') as HTMLInputElement).value),
      opacity: Number((g('edge-opacity') as HTMLInputElement).value),
      dashArray: (g('edge-dash') as HTMLInputElement).value.trim(),
      arrowStart: (g('edge-arrow-start') as HTMLInputElement).checked,
      arrowEnd: (g('edge-arrow-end') as HTMLInputElement).checked,
      arrowSize: Number((g('edge-arrow-size') as HTMLInputElement).value),
    },
    labels: {
      fontFamily: (g('label-font') as HTMLInputElement).value,
      fontSize: Number((g('label-size') as HTMLInputElement).value),
      color: hexFromColorInput(g('label-color') as HTMLInputElement, '#212529'),
      maxChars: Number((g('label-max-chars') as HTMLInputElement).value) || 24,
      maxVisible: Number((g('label-max-visible') as HTMLInputElement).value) || 80,
      visible: (g('label-visible') as HTMLInputElement).checked,
    },
    semanticZoom: {
      enabled: (g('sz-enabled') as HTMLInputElement).checked,
      metric: g('sz-metric').value as SemanticZoomMetric,
      detailedThreshold: Number((g('sz-detailed') as HTMLInputElement).value),
      nearThreshold: Number((g('sz-near') as HTMLInputElement).value),
      hysteresis: Number((g('sz-hysteresis') as HTMLInputElement).value),
    },
    animation: {
      duration: Number((g('anim-duration') as HTMLInputElement).value),
      disableOptional: (g('anim-disable-optional') as HTMLInputElement).checked,
    },
  }
}

function applyControlsToViewer() {
  if (!viewer) return
  const c = readControls()
  viewer.setTheme(c.theme)
  viewer.updateStyle({
    disk: c.disk,
    nodes: c.nodes,
    edges: c.edges,
    labels: c.labels,
    semanticZoom: c.semanticZoom,
    animation: c.animation,
  })
  viewer.refreshStyles()
  refreshJsonPanel()
}

function syncTelemetry() {
  if (!viewer) return
  const d = viewer.getDiagnostics()
  document.getElementById('tel-rebuild')!.textContent = `rebuildCount: ${d.rebuildCount}`
  document.getElementById('tel-epoch')!.textContent = `styleEpoch: ${d.styleEpoch}`
  const focus = d.focusId.length > 36 ? `…${d.focusId.slice(-24)}` : d.focusId
  document.getElementById('tel-focus')!.textContent = `focusId: ${focus}`
  document.getElementById('tel-selection')!.textContent = `selection: ${viewer.getSelection().length}`
}

function refreshJsonPanel() {
  if (!viewer) return
  document.getElementById('json-out')!.textContent = viewer.exportStyle()
}

function restoreControlState(c: ReturnType<typeof readControls>) {
  const set = (id: string, value: string | number | boolean) => {
    const el = document.getElementById(id) as HTMLInputElement | HTMLSelectElement
    if (el.type === 'checkbox') (el as HTMLInputElement).checked = Boolean(value)
    else el.value = String(value)
  }
  set('theme', c.theme)
  set('disk-bg', c.disk.background)
  set('disk-border', c.disk.borderColor)
  set('disk-border-width', c.disk.borderWidth)
  set('disk-border-visible', c.disk.borderVisible)
  set('node-shape', c.nodes.shape)
  set('node-radius', c.nodes.radius)
  set('node-fill', c.nodes.fill)
  set('node-stroke', c.nodes.stroke)
  set('node-opacity', c.nodes.opacity)
  set('node-halo', c.nodes.haloWidth)
  set('edge-stroke', c.edges.stroke)
  set('edge-width', c.edges.width)
  set('edge-opacity', c.edges.opacity)
  set('edge-dash', c.edges.dashArray)
  set('edge-arrow-start', c.edges.arrowStart)
  set('edge-arrow-end', c.edges.arrowEnd)
  set('edge-arrow-size', c.edges.arrowSize)
  set('label-font', c.labels.fontFamily)
  set('label-size', c.labels.fontSize)
  set('label-color', c.labels.color)
  set('label-max-chars', c.labels.maxChars)
  set('label-max-visible', c.labels.maxVisible)
  set('label-visible', c.labels.visible)
  set('sz-enabled', c.semanticZoom.enabled)
  set('sz-metric', c.semanticZoom.metric)
  set('sz-detailed', c.semanticZoom.detailedThreshold)
  set('sz-near', c.semanticZoom.nearThreshold)
  set('sz-hysteresis', c.semanticZoom.hysteresis)
  set('anim-duration', c.animation.duration)
  set('anim-disable-optional', c.animation.disableOptional)
}

function seedControlDefaults(v: PoincareViewer) {
  const s = v.getStyle()
  const set = (id: string, value: string | number | boolean) => {
    const el = document.getElementById(id) as HTMLInputElement | HTMLSelectElement
    if (el.type === 'checkbox') (el as HTMLInputElement).checked = Boolean(value)
    else el.value = String(value)
  }
  set('theme', v.getTheme())
  set('disk-bg', s.disk.background)
  set('disk-border', s.disk.borderColor)
  set('disk-border-width', s.disk.borderWidth)
  set('disk-border-visible', s.disk.borderVisible)
  set('node-shape', s.nodes.shape)
  set('node-radius', s.nodes.radius)
  set('node-fill', s.nodes.fill)
  set('node-stroke', s.nodes.stroke)
  set('node-opacity', s.nodes.opacity)
  set('node-halo', s.nodes.haloWidth)
  set('edge-stroke', s.edges.stroke)
  set('edge-width', s.edges.width)
  set('edge-opacity', s.edges.opacity)
  set('edge-dash', s.edges.dashArray)
  set('edge-arrow-start', s.edges.arrowStart)
  set('edge-arrow-end', s.edges.arrowEnd)
  set('edge-arrow-size', s.edges.arrowSize)
  set('label-font', s.labels.fontFamily)
  set('label-size', s.labels.fontSize)
  set('label-color', s.labels.color)
  set('label-max-chars', s.labels.maxChars ?? 24)
  set('label-max-visible', s.labels.maxVisible ?? 80)
  set('label-visible', s.labels.visible)
  set('sz-enabled', s.semanticZoom.enabled ?? false)
  set('sz-metric', s.semanticZoom.metric ?? 'diskRadius')
  set('sz-detailed', s.semanticZoom.detailedThreshold ?? 0.35)
  set('sz-near', s.semanticZoom.nearThreshold ?? 0.72)
  set('sz-hysteresis', s.semanticZoom.hysteresis ?? 0.04)
  set('anim-duration', s.animation.duration)
  set('anim-disable-optional', s.animation.disableOptional)
}

async function mountViewer(dataset: DatasetId) {
  const gen = ++mountGeneration
  const preservedControls = viewer ? readControls() : null
  if (viewer) {
    viewer.destroy()
    viewer = null
    stage.replaceChildren()
  }
  const { graph, focus, root } = await loadGraph(dataset)
  if (gen !== mountGeneration) return
  const hubs = dataset === 'spring' ? 'hide' : 'show'
  viewer = new PoincareViewer({
    container: stage,
    graph,
    initialFocus: focus,
    mount: { sessionRootId: root, restrictToSessionComponent: dataset === 'spring' },
    view: { edges: 'focus', labels: 'priority', nodes: 'all', hubs },
    width: 880,
    height: 880,
  })
  await viewer.ready
  if (gen !== mountGeneration) {
    viewer.destroy()
    viewer = null
    return
  }
  if (preservedControls) restoreControlState(preservedControls)
  else seedControlDefaults(viewer)
  applyControlsToViewer()
  viewer.on('focusChanged', syncTelemetry)
  viewer.on('selectionChange', syncTelemetry)
  syncTelemetry()
}

function wireSidebar() {
  const sidebar = document.getElementById('sidebar')!
  sidebar.addEventListener('input', () => applyControlsToViewer())
  sidebar.addEventListener('change', () => applyControlsToViewer())
}

document.getElementById('dataset')!.addEventListener('change', () => {
  const id = (document.getElementById('dataset') as HTMLSelectElement).value as DatasetId
  void mountViewer(id)
})

document.getElementById('btn-reset')!.onclick = () => {
  viewer?.resetStyle()
  if (viewer) seedControlDefaults(viewer)
  applyControlsToViewer()
  hideJsonError()
}

document.getElementById('btn-copy')!.onclick = async () => {
  const text = viewer?.exportStyle() ?? ''
  await navigator.clipboard.writeText(text)
}

document.getElementById('btn-download')!.onclick = () => {
  const text = viewer?.exportStyle() ?? ''
  const blob = new Blob([text], { type: 'application/json' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = 'poincare-style.json'
  a.click()
  URL.revokeObjectURL(a.href)
}

function showJsonError(msg: string) {
  const el = document.getElementById('json-error')!
  el.hidden = false
  el.textContent = msg
}

function hideJsonError() {
  const el = document.getElementById('json-error')!
  el.hidden = true
  el.textContent = ''
}

document.getElementById('btn-import')!.addEventListener('change', async (ev) => {
  const file = (ev.target as HTMLInputElement).files?.[0]
  if (!file || !viewer) return
  try {
    const text = await file.text()
    viewer.importStyle(text)
    seedControlDefaults(viewer)
    applyControlsToViewer()
    hideJsonError()
  } catch (e) {
    showJsonError(e instanceof Error ? e.message : String(e))
  }
  ;(ev.target as HTMLInputElement).value = ''
})

await mountViewer('hierarchy')
wireSidebar()

document.body.dataset.done = '1'

window.stylePlayground = {
  get viewer() {
    if (!viewer) throw new Error('no viewer')
    return viewer
  },
  switchDataset: (name) => mountViewer(name as DatasetId),
  getTelemetry() {
    if (!viewer) throw new Error('no viewer')
    const d = viewer.getDiagnostics()
    return {
      rebuildCount: d.rebuildCount,
      styleEpoch: d.styleEpoch,
      focusId: d.focusId,
      selection: viewer.getSelection().length,
    }
  },
  exportJson: () => viewer?.exportStyle() ?? '',
  importJson: (json) => {
    viewer?.importStyle(json)
    if (viewer) seedControlDefaults(viewer)
    applyControlsToViewer()
  },
}

setInterval(syncTelemetry, 500)