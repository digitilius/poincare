import '@digitilius/poincare/style.css'
import { PoincareViewer } from '@digitilius/poincare'
import graph from './graph.json'

declare global {
  interface Window {
    hierarchyDemo: { viewer: PoincareViewer }
  }
}

const container = document.getElementById('stage')!
const viewer = new PoincareViewer({
  container,
  graph,
  initialFocus: 'ceo',
  mount: { sessionRootId: 'ceo' },
  view: { edges: 'focus', labels: 'priority', nodes: 'all', hubs: 'show' },
  width: 900,
  height: 900,
})

await viewer.ready
document.body.dataset.done = '1'
window.hierarchyDemo = { viewer }