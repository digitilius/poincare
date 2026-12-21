import { test, expect } from '@playwright/test'

const AUDIT = 'http://localhost:4175/?audit=1'
const HIERARCHY = 'http://localhost:4174/'

const PNG1 =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='

async function waitReady(page: import('@playwright/test').Page) {
  await page.waitForFunction(() => document.body.dataset.done === '1')
}

test('semantic zoom: navigation changes LOD without rebuild', async ({ page }) => {
  await page.goto(AUDIT)
  await waitReady(page)
  const result = await page.evaluate(async () => {
    const v = (window as unknown as { conceptDemo: { viewer: { updateStyle: (p: unknown) => void; refreshStyles: () => void; focus: (id: string) => Promise<{ rebuildCount: number }>; getDiagnostics: () => { rebuildCount: number }; getFocusId: () => string } } }).conceptDemo.viewer
    v.updateStyle({
      semanticZoom: {
        enabled: true,
        metric: 'diskRadius',
        detailedThreshold: 0.35,
        nearThreshold: 0.72,
        levels: {
          peripheral: { labels: { visible: false } },
          detailed: { labels: { visible: true } },
        },
      },
    })
    v.refreshStyles()
    const start = v.getDiagnostics().rebuildCount
    const r1 = await v.focus('b')
    const r2 = await v.focus('c')
    return { start, r1: r1.rebuildCount, r2: r2.rebuildCount, focus: v.getFocusId() }
  })
  expect(result.start).toBe(0)
  expect(result.r1).toBe(0)
  expect(result.r2).toBe(0)
  expect(result.focus).toBe('c')
})

test('custom node renderer tracks drag and disposes on unregister', async ({ page }) => {
  await page.goto(AUDIT)
  await waitReady(page)
  const stats = await page.evaluate(async () => {
    const w = window as unknown as {
      conceptDemo: {
        viewer: {
          registerNodeRenderer: (n: string, r: unknown) => void
          unregisterNodeRenderer: (n: string) => void
          updateStyle: (p: unknown) => void
          refreshStyles: () => void
          focus: (id: string) => Promise<unknown>
        }
        nodeCenters: (id: string) => { node: DOMRect | null; shape: DOMRect | null }
      }
      __pncR: { mount: number; update: number; dispose: number }
    }
    w.__pncR = { mount: 0, update: 0, dispose: 0 }
    const viewer = w.conceptDemo.viewer
    viewer.registerNodeRenderer('dot', {
      mount(host: SVGGElement) {
        w.__pncR.mount++
        const c = document.createElementNS('http://www.w3.org/2000/svg', 'circle')
        c.setAttribute('class', 'test-custom-node')
        c.setAttribute('r', '0.02')
        c.setAttribute('fill', '#ff00aa')
        host.appendChild(c)
      },
      update() {
        w.__pncR.update++
      },
      dispose() {
        w.__pncR.dispose++
      },
    })
    viewer.updateStyle({ nodes: { renderer: 'dot', shape: 'circle', haloWidth: 2 } })
    viewer.refreshStyles()
    await viewer.focus('b')
    const start = w.conceptDemo.nodeCenters('b')
    const nx = start.node!.x + start.node!.width / 2
    const ny = start.node!.y + start.node!.height / 2
    return { nx, ny, mount: w.__pncR.mount, update: w.__pncR.update }
  })
  expect(stats.mount).toBeGreaterThan(0)
  await page.mouse.move(stats.nx, stats.ny)
  await page.mouse.down()
  await page.mouse.move(stats.nx + 40, stats.ny + 25, { steps: 6 })
  const mid = await page.evaluate(() => {
    const fn = (window as unknown as { conceptDemo: { nodeCenters: (id: string) => { node: DOMRect | null; shape: DOMRect | null } } }).conceptDemo.nodeCenters
    const custom = document.querySelector('g.pnc-node-g[data-graph-id="b"] .test-custom-node')?.getBoundingClientRect() ?? null
    const { node } = fn('b')
    if (!node || !custom) return 999
    const ncx = node.x + node.width / 2
    const ncy = node.y + node.height / 2
    const ccx = custom.x + custom.width / 2
    const ccy = custom.y + custom.height / 2
    return Math.hypot(ncx - ccx, ncy - ccy)
  })
  await page.mouse.up()
  expect(mid).toBeLessThan(10)
  const disposed = await page.evaluate(() => {
    const w = window as unknown as {
      conceptDemo: { viewer: { unregisterNodeRenderer: (n: string) => void; refreshStyles: () => void; destroy: () => void } }
      __pncR: { dispose: number }
    }
    w.conceptDemo.viewer.unregisterNodeRenderer('dot')
    w.conceptDemo.viewer.refreshStyles()
    const d1 = w.__pncR.dispose
    return d1
  })
  expect(disposed).toBeGreaterThan(0)
})

test('safe images: base64 renders; javascript rejected without fetch', async ({ page }) => {
  await page.goto(AUDIT)
  await waitReady(page)
  let fetchCount = 0
  await page.route('**/*', (route) => {
    fetchCount++
    return route.continue()
  })
  const hasImage = await page.evaluate((png) => {
    const v = (window as unknown as { conceptDemo: { viewer: { updateStyle: (p: unknown) => void; refreshStyles: () => void; focus: (id: string) => Promise<unknown> } } }).conceptDemo.viewer
    v.updateStyle({ nodes: { image: png, shape: 'circle', haloWidth: 2 } })
    v.refreshStyles()
    return !!document.querySelector('image.poincare-node-image[href]')
  }, PNG1)
  expect(hasImage).toBe(true)
  const rejected = await page.evaluate(() => {
    try {
      ;(window as unknown as { conceptDemo: { viewer: { updateStyle: (p: unknown) => void } } }).conceptDemo.viewer.updateStyle({
        nodes: { image: 'javascript:alert(1)' },
      })
      return false
    } catch {
      return true
    }
  })
  expect(rejected).toBe(true)
  const before = fetchCount
  await page.evaluate(() => {
    try {
      ;(window as unknown as { conceptDemo: { viewer: { setNodeStyle: (fn: unknown) => void } } }).conceptDemo.viewer.setNodeStyle(() => ({
        image: 'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg"/>',
      }))
    } catch {
      /* ignore */
    }
  })
  expect(fetchCount).toBe(before)
})

test('label truncation expands on hover and focus', async ({ page }) => {
  await page.goto(AUDIT)
  await waitReady(page)
  const label = 'VeryLongLabelForTruncationTest'
  await page.evaluate(async (text) => {
    const v = (window as unknown as { conceptDemo: { viewer: { updateStyle: (p: unknown) => void; setLabelFormatter: (fn: unknown) => void; refreshStyles: () => void; focus: (id: string) => Promise<unknown> } } }).conceptDemo.viewer
    v.setLabelFormatter((n: { id: string }) => (n.id === 'a' ? text : n.id))
    v.updateStyle({ labels: { maxChars: 10 } })
    await v.focus('b')
    v.refreshStyles()
  }, label)
  const base = await page.evaluate(() => {
    const t = document.querySelector('text.caption[data-poincare-node-id="a"]')
    return t?.textContent ?? ''
  })
  expect(base.endsWith('…')).toBe(true)
  const pos = await page.evaluate(() => {
    const fn = (window as unknown as { conceptDemo: { nodeCenters: (id: string) => { node: DOMRect | null } } }).conceptDemo.nodeCenters
    const { node } = fn('a')
    if (!node) return null
    return { x: node.x + node.width / 2, y: node.y + node.height / 2 }
  })
  await page.mouse.move(pos!.x, pos!.y)
  await page.waitForTimeout(120)
  const hoverText = await page.evaluate(() => document.querySelector('text.caption[data-poincare-node-id="a"]')?.textContent)
  expect(hoverText).toBe(label)
  await page.mouse.move(0, 0)
  await page.waitForTimeout(120)
  const afterLeave = await page.evaluate(() => document.querySelector('text.caption[data-poincare-node-id="a"]')?.textContent)
  expect(afterLeave?.endsWith('…')).toBe(true)
})

test('labels.maxVisible updates at runtime without rebuild', async ({ page }) => {
  await page.goto(HIERARCHY)
  await page.waitForFunction(() => document.body.dataset.done === '1')
  await page.evaluate(() => {
    const el = document.getElementById('stage')
    if (el) {
      el.style.width = '620px'
      el.style.height = '700px'
    }
  })
  await page.waitForTimeout(150)
  const result = await page.evaluate(async () => {
    const v = (window as unknown as {
      hierarchyDemo: {
        viewer: {
          updateStyle: (p: unknown) => void
          refreshStyles: () => void
          getDiagnostics: () => { rebuildCount: number }
        }
      }
    }).hierarchyDemo.viewer
    const visibleCaptionCount = () =>
      [...document.querySelectorAll('text.caption')].filter((el) => {
        const bb = el.getBoundingClientRect()
        if (bb.width < 1 || bb.height < 1) return false
        const st = window.getComputedStyle(el)
        return st.visibility !== 'hidden' && st.display !== 'none' && Number(st.opacity) > 0.05
      }).length
    const settle = () => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())))
    const rebuildStart = v.getDiagnostics().rebuildCount
    v.updateStyle({ labels: { maxVisible: 2 } })
    v.refreshStyles()
    await settle()
    const low = visibleCaptionCount()
    v.updateStyle({ labels: { maxVisible: 30 } })
    v.refreshStyles()
    await settle()
    const high = visibleCaptionCount()
    v.updateStyle({ labels: { maxVisible: null } })
    v.refreshStyles()
    await settle()
    const reset = visibleCaptionCount()
    return { rebuildStart, rebuildEnd: v.getDiagnostics().rebuildCount, low, high, reset }
  })
  expect(result.rebuildStart).toBe(0)
  expect(result.rebuildEnd).toBe(0)
  expect(result.high).toBeGreaterThan(result.low)
  expect(result.reset).toBeGreaterThan(result.low)
})