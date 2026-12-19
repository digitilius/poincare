import '@digitilius/poincare/style.css'
import { PoincareViewer, type PoincareGraphInput } from '@digitilius/poincare'
import graph from './graph.json'

const graphInput = graph as PoincareGraphInput

declare global {
  interface Window {
    conceptDemo: { viewer: PoincareViewer; remount: (el: HTMLElement) => Promise<void> }
  }
}

const container = document.getElementById('stage')!
function createViewer(container: HTMLElement) {
  return new PoincareViewer({
    container,
    graph: graphInput,
    initialFocus: 'a',
    mount: { sessionRootId: 'a' },
    view: { edges: 'focus', labels: 'priority', nodes: 'all', hubs: 'show' },
    width: 800,
    height: 800,
  })
}

const viewer = createViewer(container)

await viewer.ready
document.body.dataset.done = '1'
window.conceptDemo = {
  viewer,
  async remount(el: HTMLElement) {
    const v = createViewer(el)
    await v.ready
    this.viewer = v
  },
}