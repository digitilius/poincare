import { test, expect } from '@playwright/test'

const URL = 'http://127.0.0.1:4175/'

type ConceptWindow = {
  conceptDemo: {
    viewer: {
      getScale: () => number
      getScaleBounds: () => { min: number; max: number; initial: number }
      setScale: (s: number, o?: { animate?: boolean }) => Promise<void>
      setOptions: (p: { labels?: string }) => Promise<void>
      ready: Promise<void>
    }
  }
}

test('setScale instant and animated', async ({ page }) => {
  await page.goto(URL)
  await page.waitForFunction(() => document.body.dataset.done === '1')

  const low = await page.evaluate(async () => {
    const v = (window as unknown as ConceptWindow).conceptDemo.viewer
    const b = v.getScaleBounds()
    const target = Math.min(b.max * 0.25, b.min * 4)
    await v.setScale(target, { animate: false })
    return v.getScale()
  })

  await page.evaluate(async (start) => {
    const v = (window as unknown as ConceptWindow).conceptDemo.viewer
    await v.setScale(start * 1.3, { animate: false })
  }, low)

  const instant = await page.evaluate(() => (window as unknown as ConceptWindow).conceptDemo.viewer.getScale())
  expect(instant).toBeGreaterThan(low)

  await page.evaluate(async () => {
    const v = (window as unknown as ConceptWindow).conceptDemo.viewer
    const b = v.getScaleBounds()
    await v.setScale(b.initial, { animate: true })
  })

  await page.waitForFunction(() => {
    const v = (window as unknown as ConceptWindow).conceptDemo.viewer
    const b = v.getScaleBounds()
    return Math.abs(v.getScale() - b.initial) < 1e-5
  })
})

test('wheel zoom updates getScale and scaleChanged', async ({ page }) => {
  await page.goto(URL)
  await page.waitForFunction(() => document.body.dataset.done === '1')

  const before = await page.evaluate(async () => {
    const v = (window as unknown as ConceptWindow).conceptDemo.viewer
    const b = v.getScaleBounds()
    await v.setScale(b.min * 3, { animate: false })
    return v.getScale()
  })

  await page.evaluate(() => {
    const v = (window as unknown as ConceptWindow).conceptDemo.viewer as import('@digitilius/poincare').PoincareViewer
    ;(window as unknown as { __scaleEvents?: number[] }).__scaleEvents = []
    v.on('scaleChanged', (p) => {
      ;(window as unknown as { __scaleEvents?: number[] }).__scaleEvents!.push(p.scale)
    })
  })

  const svg = page.locator('#stage svg')
  await svg.click({ position: { x: 120, y: 120 } })
  await page.mouse.wheel(0, -600)

  await page.waitForFunction(
    (prev) => {
      const v = (window as unknown as ConceptWindow).conceptDemo.viewer
      return Math.abs(v.getScale() - prev) > 1e-9
    },
    before,
    { timeout: 20_000 },
  )

  const events = await page.evaluate(() => (window as unknown as { __scaleEvents?: number[] }).__scaleEvents ?? [])
  expect(events.length).toBeGreaterThan(0)
})

test('setOptions labels preserves user scale', async ({ page }) => {
  await page.goto(URL)
  await page.waitForFunction(() => document.body.dataset.done === '1')

  await page.evaluate(async () => {
    const v = (window as unknown as ConceptWindow).conceptDemo.viewer
    const s = v.getScale() * 1.2
    await v.setScale(s, { animate: false })
    ;(window as unknown as { __pinnedScale?: number }).__pinnedScale = v.getScale()
  })

  const pinned = await page.evaluate(() => (window as unknown as { __pinnedScale?: number }).__pinnedScale!)

  await page.evaluate(async () => {
    const v = (window as unknown as ConceptWindow).conceptDemo.viewer
    await v.setOptions({ labels: 'off' })
  })

  await page.waitForFunction((expected) => {
    const v = (window as unknown as ConceptWindow).conceptDemo.viewer
    return Math.abs(v.getScale() - expected) < 1e-6
  }, pinned)
})