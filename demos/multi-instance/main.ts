import '@digitilius/poincare/style.css'
import { PoincareViewer, type PoincareGraphInput } from '@digitilius/poincare'
import graph from './graph.json'

const graphInput = graph as PoincareGraphInput

declare global {
  interface Window {
    multiInstanceDemo: {
      viewerA: PoincareViewer | null
      viewerB: PoincareViewer
      destroyA: () => void
      reinitA: () => Promise<void>
      focusB: (id: string) => Promise<void>
    }
  }
}

function makeViewer(container: HTMLElement, theme: 'dark' | 'light', initialFocus: string) {
  return new PoincareViewer({
    container,
    graph: graphInput,
    initialFocus,
    mount: { sessionRootId: 'a' },
    view: { edges: 'focus', labels: 'priority', nodes: 'all', hubs: 'show' },
    theme,
    width: 520,
    height: 520,
  })
}

const stageA = document.getElementById('stage-a')!
const stageB = document.getElementById('stage-b')!

let viewerA: PoincareViewer | null = await (async () => {
  const v = makeViewer(stageA, 'dark', 'a')
  await v.ready
  return v
})()

const viewerB = makeViewer(stageB, 'light', 'a')
await viewerB.ready

document.getElementById('a-focus-b')!.onclick = () => void viewerA?.focus('b')
document.getElementById('a-back')!.onclick = () => void viewerA?.back()
document.getElementById('b-focus-c')!.onclick = () => void viewerB.focus('c')
document.getElementById('b-forward')!.onclick = () => void viewerB.forward()

function destroyA() {
  viewerA?.destroy()
  viewerA = null
  stageA.replaceChildren()
}

async function reinitA() {
  if (viewerA) destroyA()
  viewerA = makeViewer(stageA, 'dark', 'a')
  await viewerA.ready
}

document.getElementById('a-destroy')!.onclick = () => destroyA()
document.getElementById('a-reinit')!.onclick = () => void reinitA()

document.body.dataset.done = '1'

window.multiInstanceDemo = {
  get viewerA() {
    return viewerA
  },
  viewerB,
  destroyA,
  reinitA,
  focusB: (id) => viewerB.focus(id).then(() => undefined),
}