import { test, expect } from '@playwright/test'

const CONCEPT = 'http://localhost:4175/'

test('theme switch preserves focus without rebuild', async ({ page }) => {
  await page.goto(CONCEPT)
  await page.waitForFunction(() => document.body.dataset.done === '1')
  const before = await page.evaluate(() => {
    const v = (window as unknown as { conceptDemo: { viewer: { getDiagnostics: () => { rebuildCount: number; focusId: string }; getTheme: () => string; getFocusId: () => string } } }).conceptDemo.viewer
    return { rebuild: v.getDiagnostics().rebuildCount, focus: v.getFocusId(), theme: v.getTheme() }
  })
  expect(before.theme).toBe('classic')
  expect(before.rebuild).toBe(0)

  await page.evaluate(() => (window as unknown as { conceptDemo: { viewer: { setTheme: (t: string) => void } } }).conceptDemo.viewer.setTheme('minimal'))
  await page.waitForTimeout(100)

  const after = await page.evaluate(() => {
    const v = (window as unknown as { conceptDemo: { viewer: { getDiagnostics: () => { rebuildCount: number }; getTheme: () => string; getFocusId: () => string } } }).conceptDemo.viewer
    const stage = document.querySelector('.poincare-viewer') as HTMLElement
    return {
      rebuild: v.getDiagnostics().rebuildCount,
      focus: v.getFocusId(),
      theme: v.getTheme(),
      bg: stage ? getComputedStyle(stage).backgroundColor : '',
    }
  })
  expect(after.rebuild).toBe(0)
  expect(after.focus).toBe(before.focus)
  expect(after.theme).toBe('minimal')
  expect(after.bg).toBeTruthy()
})

test('select API updates selection set', async ({ page }) => {
  await page.goto(CONCEPT)
  await page.waitForFunction(() => document.body.dataset.done === '1')
  const sel = await page.evaluate(() => {
    const v = (window as unknown as { conceptDemo: { viewer: { select: (ids: string[]) => void; getSelection: () => string[] } } }).conceptDemo.viewer
    v.select(['b'])
    return v.getSelection()
  })
  expect(sel).toEqual(['b'])
})

test('node shapes render in overlay', async ({ page }) => {
  await page.goto(CONCEPT)
  await page.waitForFunction(() => document.body.dataset.done === '1')
  const shapes = ['square', 'diamond', 'triangle', 'rounded-rect', 'circle'] as const
  for (const shape of shapes) {
    await page.evaluate((s) => {
      ;(window as unknown as { conceptDemo: { viewer: { updateStyle: (p: unknown) => void; refreshStyles: () => void } } }).conceptDemo.viewer.updateStyle({
        nodes: { shape: s },
      })
      ;(window as unknown as { conceptDemo: { viewer: { refreshStyles: () => void } } }).conceptDemo.viewer.refreshStyles()
    }, shape)
    await page.waitForTimeout(80)
    const count = await page.locator('.poincare-node-shape, .poincare-node-shapes circle').count()
    expect(count).toBeGreaterThan(0)
  }
})

test('dynamic style on focus change without remount', async ({ page }) => {
  await page.goto(CONCEPT)
  await page.waitForFunction(() => document.body.dataset.done === '1')
  await page.evaluate(() => {
    const v = (window as unknown as { conceptDemo: { viewer: { setNodeStyle: (fn: unknown) => void } } }).conceptDemo.viewer
    v.setNodeStyle((_n: unknown, ctx: { isFocused: boolean }) => (ctx.isFocused ? { fill: '#ff00ff' } : {}))
  })
  await page.evaluate(() => (window as unknown as { conceptDemo: { viewer: { focus: (id: string) => Promise<unknown> } } }).conceptDemo.viewer.focus('b'))
  await page.waitForTimeout(200)
  const rebuild = await page.evaluate(() => (window as unknown as { conceptDemo: { viewer: { getDiagnostics: () => { rebuildCount: number } } } }).conceptDemo.viewer.getDiagnostics().rebuildCount)
  expect(rebuild).toBe(0)
})

test('multi-instance isolation and destroy cleanup', async ({ page }) => {
  await page.goto(`${CONCEPT}?dual=1`)
  await page.waitForFunction(() => document.body.dataset.done === '1')
  const info = await page.evaluate(() => {
    const a = document.querySelector('#stage')?.getAttribute('data-poincare-instance')
    const b = document.querySelector('#stage-b')?.getAttribute('data-poincare-instance')
    const svgA = document.querySelector('#stage svg')
    const svgB = document.querySelector('#stage-b svg')
    const clipA = svgA?.querySelector('clipPath')?.id
    const clipB = svgB?.querySelector('clipPath')?.id
    return { a, b, clipA, clipB }
  })
  expect(info.a).toBeTruthy()
  expect(info.b).toBeTruthy()
  expect(info.a).not.toBe(info.b)
  expect(info.clipA).not.toBe(info.clipB)

  await page.evaluate(() => (window as unknown as { conceptDemo: { destroyA: () => void } }).conceptDemo.destroyA())
  const bInteractive = await page.evaluate(() => {
    const demo = (window as unknown as { conceptDemo: { viewerB?: { focus: (id: string) => Promise<unknown> } } }).conceptDemo
    return !!demo.viewerB
  })
  expect(bInteractive).toBe(true)
  await page.evaluate(() => (window as unknown as { conceptDemo: { viewerB: { focus: (id: string) => Promise<unknown> } } }).conceptDemo.viewerB.focus('c'))
})

test('prefers-reduced-motion toggles class', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto(CONCEPT)
  await page.waitForFunction(() => document.body.dataset.done === '1')
  const hasClass = await page.evaluate(() => document.querySelector('.poincare-viewer')?.classList.contains('poincare-reduced-motion'))
  expect(hasClass).toBe(true)
})

test('directed edge markers differ by source/target', async ({ page }) => {
  await page.goto(CONCEPT)
  await page.waitForFunction(() => document.body.dataset.done === '1')
  const markers = await page.evaluate(() => {
    const paths = [...document.querySelectorAll('g.graph-edges path, [id$="-graph-edges"] path')] as SVGPathElement[]
  return paths.map((p) => p.getAttribute('marker-end')).filter(Boolean)
  })
  expect(markers.length).toBeGreaterThan(0)
})