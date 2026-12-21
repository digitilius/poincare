import '@digitilius/poincare/style.css'
import { PoincareViewer, type NodeShape, type PoincareGraphInput, type PoincareThemeName } from '@digitilius/poincare'
import graph from './graph.json'

const graphInput = graph as PoincareGraphInput

const THEMES = ['classic', 'light', 'dark', 'minimal'] as const
const SHAPES = ['circle', 'square', 'diamond', 'triangle', 'rounded-rect'] as const

declare global {
  interface Window {
    themesFourDemo: {
      viewer: PoincareViewer
      setTheme: (t: PoincareThemeName) => void
      setShape: (s: NodeShape) => void
    }
  }
}

const params = new URLSearchParams(location.search)
const initialTheme = (params.get('theme') as PoincareThemeName) || 'classic'
const initialShape = (params.get('shape') as NodeShape) || 'circle'
const freeze = params.get('freeze') === '1'

const stage = document.getElementById('stage')!

const viewer = new PoincareViewer({
  container: stage,
  graph: graphInput,
  initialFocus: 'core',
  mount: { sessionRootId: 'core' },
  view: { edges: 'focus', labels: 'priority', nodes: 'all', hubs: 'show' },
  theme: THEMES.includes(initialTheme as (typeof THEMES)[number]) ? initialTheme : 'classic',
  width: 880,
  height: 880,
})

function applyShape(shape: NodeShape) {
  viewer.updateStyle({
    nodes: { shape, radius: 0.028, haloWidth: 3 },
    animation: { duration: freeze ? 0 : 220, disableOptional: freeze },
  })
  viewer.refreshStyles()
}

function applyTheme(theme: PoincareThemeName) {
  viewer.setTheme(theme)
  viewer.refreshStyles()
}

await viewer.ready
applyShape(SHAPES.includes(initialShape as (typeof SHAPES)[number]) ? initialShape : 'circle')

function setActive(groupId: string, attr: string, value: string) {
  const group = document.getElementById(groupId)!
  for (const btn of group.querySelectorAll('button')) {
    btn.classList.toggle('active', btn.getAttribute(attr) === value)
  }
}

setActive('theme-group', 'data-theme', viewer.getTheme())
setActive('shape-group', 'data-shape', initialShape)

document.getElementById('theme-group')!.addEventListener('click', (e) => {
  const t = (e.target as HTMLElement).closest('button')?.getAttribute('data-theme') as PoincareThemeName | null
  if (!t) return
  applyTheme(t)
  setActive('theme-group', 'data-theme', t)
})

document.getElementById('shape-group')!.addEventListener('click', (e) => {
  const s = (e.target as HTMLElement).closest('button')?.getAttribute('data-shape') as NodeShape | null
  if (!s) return
  applyShape(s)
  setActive('shape-group', 'data-shape', s)
})

document.body.dataset.done = '1'
document.body.dataset.theme = viewer.getTheme()
document.body.dataset.shape = initialShape

window.themesFourDemo = {
  viewer,
  setTheme: (t) => {
    applyTheme(t)
    document.body.dataset.theme = t
    setActive('theme-group', 'data-theme', t)
  },
  setShape: (s) => {
    applyShape(s)
    document.body.dataset.shape = s
    setActive('shape-group', 'data-shape', s)
  },
}