import { test, expect } from '@playwright/test'

const CONCEPT = 'http://localhost:4175/'
const AUDIT = `${CONCEPT}?audit=1`

async function waitReady(page: import('@playwright/test').Page) {
  await page.waitForFunction(() => document.body.dataset.done === '1')
}

test('theme switch preserves focus without rebuild', async ({ page }) => {
  await page.goto(CONCEPT)
  await waitReady(page)
  const before = await page.evaluate(() => {
    const v = (window as unknown as { conceptDemo: { viewer: { getDiagnostics: () => { rebuildCount: number }; getTheme: () => string; getFocusId: () => string } } }).conceptDemo.viewer
    return { rebuild: v.getDiagnostics().rebuildCount, focus: v.getFocusId(), theme: v.getTheme() }
  })
  expect(before.theme).toBe('classic')
  expect(before.rebuild).toBe(0)

  await page.evaluate(() => (window as unknown as { conceptDemo: { viewer: { setTheme: (t: string) => void } } }).conceptDemo.viewer.setTheme('minimal'))
  await page.waitForTimeout(100)

  const after = await page.evaluate(() => {
    const v = (window as unknown as { conceptDemo: { viewer: { getDiagnostics: () => { rebuildCount: number }; getTheme: () => string; getFocusId: () => string } } }).conceptDemo.viewer
    return { rebuild: v.getDiagnostics().rebuildCount, focus: v.getFocusId(), theme: v.getTheme() }
  })
  expect(after.rebuild).toBe(0)
  expect(after.focus).toBe(before.focus)
  expect(after.theme).toBe('minimal')
})

test('non-1000 container: shapes align with node anchors', async ({ page }) => {
  await page.goto(AUDIT)
  await waitReady(page)
  await page.evaluate(() => {
    const v = (window as unknown as { conceptDemo: { viewer: { updateStyle: (p: unknown) => void; refreshStyles: () => void; focus: (id: string) => Promise<unknown> } } }).conceptDemo.viewer
    return v.focus('b')
  })
  await page.waitForTimeout(300)
  for (const shape of ['diamond', 'rounded-rect', 'square', 'triangle'] as const) {
    await page.evaluate((s) => {
      const v = (window as unknown as { conceptDemo: { viewer: { updateStyle: (p: unknown) => void; refreshStyles: () => void } } }).conceptDemo.viewer
      v.updateStyle({ nodes: { shape: s, haloWidth: 6 } })
      v.refreshStyles()
    }, shape)
    await page.waitForTimeout(120)
    const delta = await page.evaluate(() => {
      const fn = (window as unknown as { conceptDemo: { nodeCenters: (id: string) => { node: DOMRect | null; shape: DOMRect | null } } }).conceptDemo.nodeCenters
      const { node, shape } = fn('b')
      if (!node || !shape) return 999
      const ncx = node.x + node.width / 2
      const ncy = node.y + node.height / 2
      const scx = shape.x + shape.width / 2
      const scy = shape.y + shape.height / 2
      return Math.hypot(ncx - scx, ncy - scy)
    })
    expect(delta).toBeLessThan(8)
  }
})

test('shapes track nodes during drag', async ({ page }) => {
  await page.goto(AUDIT)
  await waitReady(page)
  await page.evaluate(() => {
    const v = (window as unknown as { conceptDemo: { viewer: { updateStyle: (p: unknown) => void; refreshStyles: () => void } } }).conceptDemo.viewer
    v.updateStyle({ nodes: { shape: 'diamond', haloWidth: 4 } })
    v.refreshStyles()
  })
  const start = await page.evaluate(() => {
    const fn = (window as unknown as { conceptDemo: { nodeCenters: (id: string) => { node: DOMRect | null; shape: DOMRect | null } } }).conceptDemo.nodeCenters
    return fn('b')
  })
  expect(start.node).toBeTruthy()
  const nx = start.node!.x + start.node!.width / 2
  const ny = start.node!.y + start.node!.height / 2
  await page.mouse.move(nx, ny)
  await page.mouse.down()
  await page.mouse.move(nx + 50, ny + 30, { steps: 8 })
  const mid = await page.evaluate(() => {
    const fn = (window as unknown as { conceptDemo: { nodeCenters: (id: string) => { node: DOMRect | null; shape: DOMRect | null } } }).conceptDemo.nodeCenters
    return fn('b')
  })
  await page.mouse.up()
  expect(mid.node).toBeTruthy()
  expect(mid.shape).toBeTruthy()
  const ncx = mid.node!.x + mid.node!.width / 2
  const ncy = mid.node!.y + mid.node!.height / 2
  const scx = mid.shape!.x + mid.shape!.width / 2
  const scy = mid.shape!.y + mid.shape!.height / 2
  expect(Math.hypot(ncx - scx, ncy - scy)).toBeLessThan(8)
})

test('Shift+click selects without changing focus', async ({ page }) => {
  await page.goto(AUDIT)
  await waitReady(page)
  const focusBefore = await page.evaluate(() => (window as unknown as { conceptDemo: { viewer: { getFocusId: () => string } } }).conceptDemo.viewer.getFocusId())
  const pos = await page.evaluate(() => {
    const fn = (window as unknown as { conceptDemo: { nodeCenters: (id: string) => { node: DOMRect | null } } }).conceptDemo.nodeCenters
    const { node } = fn('b')
    if (!node) return null
    return { x: node.x + node.width / 2, y: node.y + node.height / 2 }
  })
  expect(pos).toBeTruthy()
  await page.keyboard.down('Shift')
  await page.mouse.click(pos!.x, pos!.y)
  await page.keyboard.up('Shift')
  await page.waitForTimeout(100)
  const state = await page.evaluate(() => {
    const v = (window as unknown as { conceptDemo: { viewer: { getFocusId: () => string; getSelection: () => string[] } } }).conceptDemo.viewer
    return { focus: v.getFocusId(), sel: v.getSelection() }
  })
  expect(state.focus).toBe(focusBefore)
  expect(state.sel).toContain('b')
})

test('dark theme focus label pill rect is not white', async ({ page }) => {
  await page.goto(CONCEPT)
  await waitReady(page)
  const fills = await page.evaluate(() => {
    const v = (window as unknown as { conceptDemo: { viewer: { setTheme: (t: string) => void; refreshStyles: () => void } } }).conceptDemo.viewer
    v.setTheme('dark')
    v.refreshStyles()
    const white = new Set(['rgb(255, 255, 255)', '#ffffff', '#fff', 'white'])
    const rects = [
      ...document.querySelectorAll('rect.caption-background, rect.caption-hover'),
    ] as SVGRectElement[]
    return rects
      .filter((r) => {
        const b = r.getBoundingClientRect()
        return b.width > 0.5 && b.height > 0.5
      })
      .map((r) => window.getComputedStyle(r).fill)
      .map((fill) => ({ fill, white: white.has(fill) }))
  })
  expect(fills.length).toBeGreaterThan(0)
  expect(fills.every((x) => !x.white)).toBe(true)
})

test('Shift+click on empty disk does not toggle selection', async ({ page }) => {
  await page.goto(AUDIT)
  await waitReady(page)
  const before = await page.evaluate(() => {
    const v = (window as unknown as { conceptDemo: { viewer: { getSelection: () => string[] } } }).conceptDemo.viewer
    return [...v.getSelection()].sort()
  })
  const box = await page.locator('#stage').boundingBox()
  expect(box).toBeTruthy()
  await page.keyboard.down('Shift')
  await page.mouse.click(box!.x + 12, box!.y + 12)
  await page.keyboard.up('Shift')
  await page.waitForTimeout(80)
  const after = await page.evaluate(() => {
    const v = (window as unknown as { conceptDemo: { viewer: { getSelection: () => string[] } } }).conceptDemo.viewer
    return [...v.getSelection()].sort()
  })
  expect(after).toEqual(before)
})

test('Shift+click after leaving node does not toggle stale selection', async ({ page }) => {
  await page.goto(AUDIT)
  await waitReady(page)
  const focusBefore = await page.evaluate(() =>
    (window as unknown as { conceptDemo: { viewer: { getFocusId: () => string } } }).conceptDemo.viewer.getFocusId(),
  )
  const pos = await page.evaluate(() => {
    const fn = (window as unknown as { conceptDemo: { nodeCenters: (id: string) => { node: DOMRect | null } } }).conceptDemo.nodeCenters
    const { node } = fn('b')
    if (!node) return null
    return { x: node.x + node.width / 2, y: node.y + node.height / 2 }
  })
  expect(pos).toBeTruthy()
  await page.mouse.move(pos!.x, pos!.y)
  await page.waitForTimeout(80)
  await page.mouse.move(pos!.x + 250, pos!.y + 250, { steps: 12 })
  await page.waitForTimeout(80)
  await page.keyboard.down('Shift')
  await page.mouse.click(pos!.x + 250, pos!.y + 250)
  await page.keyboard.up('Shift')
  await page.waitForTimeout(80)
  const state = await page.evaluate(() => {
    const v = (window as unknown as { conceptDemo: { viewer: { getSelection: () => string[]; getFocusId: () => string } } }).conceptDemo.viewer
    return { sel: [...v.getSelection()].sort(), focus: v.getFocusId() }
  })
  expect(state.sel).toEqual([])
  expect(state.focus).toBe(focusBefore)
})

test('arrow endpoint outside node after larger radius', async ({ page }) => {
  await page.goto(AUDIT)
  await waitReady(page)
  await page.evaluate(() => {
    const v = (window as unknown as { conceptDemo: { viewer: { updateStyle: (p: unknown) => void; refreshStyles: () => void } } }).conceptDemo.viewer
    v.updateStyle({ nodes: { radius: 0.045, shape: 'circle' } })
    v.refreshStyles()
  })
  await page.waitForTimeout(200)
  const metric = await page.evaluate(() => {
    const root = document.querySelector('#stage svg')
    const paths = [...(root?.querySelectorAll('g.graph-edges path') || [])] as SVGPathElement[]
    const path = paths[0]
    if (!path) return null
    const len = path.getTotalLength()
    const end = path.getPointAtLength(len)
    const circle = document.querySelector('[id$="-nodes"] circle, #nodes circle') as SVGCircleElement | null
    const ctm = root!.getScreenCTM()!
    const pt = root!.createSVGPoint()
    pt.x = end.x
    pt.y = end.y
    const sp = pt.matrixTransform(ctm)
    const node = circle?.getBoundingClientRect()
    if (!node) return null
    const cx = node.x + node.width / 2
    const cy = node.y + node.height / 2
    const dist = Math.hypot(sp.x - cx, sp.y - cy)
    return { dist, r: Math.min(node.width, node.height) / 2 }
  })
  expect(metric).toBeTruthy()
  expect(metric!.dist).toBeGreaterThan(metric!.r * 0.85)
})

test('updateStyle deep merge and formatter reset and invalid inputs', async ({ page }) => {
  await page.goto(CONCEPT)
  await waitReady(page)
  const mergeOk = await page.evaluate(() => {
    const v = (window as unknown as { conceptDemo: { viewer: { updateStyle: (p: unknown) => void; getStyle: () => { nodes: { fill: string; stroke: string } } } } }).conceptDemo.viewer
    v.updateStyle({ nodes: { stroke: '#010101' } })
    v.updateStyle({ nodes: { fill: '#020202' } })
    const n = v.getStyle().nodes
    return n.fill === '#020202' && n.stroke === '#010101'
  })
  expect(mergeOk).toBe(true)

  const labelOk = await page.evaluate(() => {
    const v = (window as unknown as { conceptDemo: { viewer: { setLabelFormatter: (fn: unknown) => void; refreshStyles: () => void } } }).conceptDemo.viewer
    v.setLabelFormatter((_n: unknown, _c: unknown, d: string) => `FMT:${d}`)
    v.refreshStyles()
    const t = document.querySelector('text.caption[data-poincare-node-id="a"]')?.textContent || ''
    v.setLabelFormatter(null)
    v.refreshStyles()
    const t2 = document.querySelector('text.caption[data-poincare-node-id="a"]')?.textContent || ''
    return { t, t2 }
  })
  expect(labelOk.t.startsWith('FMT:')).toBe(true)
  expect(labelOk.t2).toBe('Alpha')

  for (const bad of ['url(https://evil.example)', 'url("http://evil.example")', 'url(//evil.example)']) {
    await expect(
      page.evaluate((fill) => {
        try {
          ;(window as unknown as { conceptDemo: { viewer: { setStyle: (p: unknown) => void } } }).conceptDemo.viewer.setStyle({
            nodes: { fill },
          })
          return false
        } catch {
          return true
        }
      }, bad),
    ).resolves.toBe(true)
  }

  await expect(
    page.evaluate(() => {
      try {
        ;(window as unknown as { conceptDemo: { viewer: { setTheme: (t: string) => void } } }).conceptDemo.viewer.setTheme('bogus')
        return false
      } catch {
        return true
      }
    }),
  ).resolves.toBe(true)
})

test('multi-instance isolation and destroy cleanup', async ({ page }) => {
  await page.goto(`${CONCEPT}?dual=1`)
  await waitReady(page)
  const info = await page.evaluate(() => {
    const a = document.querySelector('#stage')?.getAttribute('data-poincare-instance')
    const b = document.querySelector('#stage-b')?.getAttribute('data-poincare-instance')
    return { a, b }
  })
  expect(info.a).toBeTruthy()
  expect(info.b).toBeTruthy()
  expect(info.a).not.toBe(info.b)

  await page.evaluate(() => (window as unknown as { conceptDemo: { destroyA: () => void } }).conceptDemo.destroyA())
  await page.evaluate(() => (window as unknown as { conceptDemo: { viewerB: { focus: (id: string) => Promise<unknown> } } }).conceptDemo.viewerB.focus('c'))
})

test('prefers-reduced-motion toggles class', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto(CONCEPT)
  await waitReady(page)
  const hasClass = await page.evaluate(() => document.querySelector('.poincare-viewer')?.classList.contains('poincare-reduced-motion'))
  expect(hasClass).toBe(true)
})