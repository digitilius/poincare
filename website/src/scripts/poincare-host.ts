import { getSiteTheme, mapSiteThemeToViewer } from './theme-init'
import type { PoincareGraphInput, PoincareNeighborhood, PoincareViewer } from '@digitilius/poincare'

export type PoincareHostHandle = { destroy: () => void }

function collectNeighbors(n: PoincareNeighborhood): Array<{ id: string; label: string }> {
  const seen = new Set<string>()
  const out: Array<{ id: string; label: string }> = []
  const buckets = [...n.incoming, ...n.outgoing, ...n.both, ...n.undirected]
  for (const e of buckets) {
    if (!e.mounted || !e.visibleInView || seen.has(e.id)) continue
    seen.add(e.id)
    out.push({ id: e.id, label: e.label })
  }
  return out.slice(0, 12)
}

function measureStage(stage: HTMLElement) {
  const width = Math.max(180, Math.floor(stage.clientWidth || 320))
  const height = Math.max(180, Math.floor(width * 0.92))
  return { width, height }
}

export async function mountPoincareEmbed(root: HTMLElement): Promise<PoincareHostHandle> {
  const stage = root.querySelector<HTMLElement>('[data-stage]')
  const status = root.querySelector<HTMLElement>('[data-status]')
  const focusLabel = root.querySelector<HTMLElement>('[data-focus-label]')
  const neighbors = root.querySelector<HTMLUListElement>('[data-neighbor-list]')
  if (!stage || !status || !focusLabel || !neighbors) {
    throw new Error('Poincaré embed markup is incomplete')
  }

  const graphUrl = root.dataset.graphUrl
  const initialFocus = root.dataset.initialFocus || 'info-space'

  let viewer: PoincareViewer | null = null
  let aborted = false
  let themeListener: ((e: Event) => void) | null = null
  let swapListener: (() => void) | null = null
  let pageHideListener: (() => void) | null = null

  const setStatus = (text: string) => {
    status.textContent = text
  }

  let labelById = new Map<string, string>()

  const updateReadout = (v: PoincareViewer) => {
    const hood = v.getNeighborhood()
    const focusId = hood.focusId
  const label = labelById.get(focusId) ?? focusId
    focusLabel.textContent = `${label} (${focusId})`
    const list = collectNeighbors(hood)
    neighbors.replaceChildren()
    for (const item of list) {
      const li = document.createElement('li')
      const btn = document.createElement('button')
      btn.type = 'button'
      btn.textContent = item.label
      btn.addEventListener('click', () => {
        void v.focus(item.id)
      })
      li.append(btn)
      neighbors.append(li)
    }
    neighbors.setAttribute(
      'aria-label',
      list.length ? `Neighbors of ${focusId}` : `No visible neighbors for ${focusId}`,
    )
  }

  const teardown = () => {
    if (themeListener) window.removeEventListener('poincare-site-theme', themeListener)
    if (swapListener) document.removeEventListener('astro:before-swap', swapListener)
    if (pageHideListener) window.removeEventListener('pagehide', pageHideListener)
    if (viewer) {
      viewer.destroy()
      viewer = null
    }
    stage.replaceChildren()
  }

  pageHideListener = () => teardown()
  swapListener = () => teardown()
  window.addEventListener('pagehide', pageHideListener)
  document.addEventListener('astro:before-swap', swapListener)

  try {
    if (!graphUrl) throw new Error('Missing data-graph-url')
    setStatus('Loading graph…')
    const res = await fetch(graphUrl)
    if (!res.ok) throw new Error(`Graph fetch failed (${res.status})`)
    const graph = (await res.json()) as PoincareGraphInput
    labelById = new Map(graph.nodes.map((n) => [n.id, n.label]))

    setStatus('Loading viewer…')
    const [{ PoincareViewer: Viewer }, _css] = await Promise.all([
      import('@digitilius/poincare'),
      import('@digitilius/poincare/style.css'),
    ])
    if (aborted) return { destroy: teardown }

    const { width, height } = measureStage(stage)
    viewer = new Viewer({
      container: stage,
      graph,
      initialFocus,
      mount: { sessionRootId: initialFocus },
      view: { edges: 'focus', labels: 'priority', nodes: 'all', hubs: 'show' },
      theme: mapSiteThemeToViewer(getSiteTheme()),
      width,
      height,
    })

    await viewer.ready
    if (aborted) {
      teardown()
      return { destroy: teardown }
    }

    setStatus('Live — select a node to change focus.')
    root.dataset.poincareReady = 'true'
    updateReadout(viewer)

    viewer.on('focusChanged', () => {
      updateReadout(viewer!)
    })
    viewer.on('neighborhoodChanged', () => {
      updateReadout(viewer!)
    })
    viewer.on('error', ({ error }) => {
      setStatus(`Error: ${error.message}`)
      root.dataset.poincareError = 'true'
    })

    themeListener = () => {
      viewer?.setTheme(mapSiteThemeToViewer(getSiteTheme()))
    }
    window.addEventListener('poincare-site-theme', themeListener)
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e)
    setStatus(`Could not mount viewer: ${msg}`)
    root.dataset.poincareError = 'true'
  }

  return {
    destroy() {
      aborted = true
      teardown()
    },
  }
}
