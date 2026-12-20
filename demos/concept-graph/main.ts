import '@digitilius/poincare/style.css'
import { PoincareViewer, type PoincareGraphInput } from '@digitilius/poincare'
import graph from './graph.json'

const graphInput = graph as PoincareGraphInput

declare global {
  interface Window {
    conceptDemo: {
      viewer: PoincareViewer
      viewerB?: PoincareViewer
      remount: (el: HTMLElement) => Promise<void>
      destroyA: () => void
    }
  }
}

function createViewer(container: HTMLElement, theme?: 'light' | 'dark' | 'classic' | 'minimal') {
  return new PoincareViewer({
    container,
    graph: graphInput,
    initialFocus: 'a',
    mount: { sessionRootId: 'a' },
    view: { edges: 'focus', labels: 'priority', nodes: 'all', hubs: 'show' },
    theme,
    width: 800,
    height: 800,
  })
}

const params = new URLSearchParams(location.search)
const dual = params.get('dual') === '1'

const container = document.getElementById('stage')!
const viewer = createViewer(container, dual ? 'light' : 'classic')

await viewer.ready

let viewerB: PoincareViewer | undefined
if (dual) {
  const elB = document.createElement('div')
  elB.id = 'stage-b'
  container.parentElement?.appendChild(elB)
  viewerB = createViewer(elB, 'dark')
  await viewerB.ready
}

document.body.dataset.done = '1'
window.conceptDemo = {
  viewer,
  viewerB,
  async remount(el: HTMLElement) {
    const v = createViewer(el)
    await v.ready
    this.viewer = v
  },
  destroyA() {
    this.viewer.destroy()
  },
}