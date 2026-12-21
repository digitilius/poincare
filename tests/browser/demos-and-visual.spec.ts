import { test, expect } from '@playwright/test'

const PLAYGROUND = 'http://localhost:4176/'
const THEMES_FOUR = 'http://localhost:4177/'
const CODE_EXPLORER = 'http://localhost:4178/'
const TREE = 'http://localhost:4179/'
const MULTI = 'http://localhost:4180/'

const THEMES = ['classic', 'light', 'dark', 'minimal'] as const
const SHAPES = ['circle', 'square', 'diamond', 'triangle', 'rounded-rect'] as const

async function waitDone(page: import('@playwright/test').Page) {
  await page.waitForFunction(() => document.body.dataset.done === '1', { timeout: 180_000 })
}

async function noPageErrors(page: import('@playwright/test').Page) {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text())
  })
  return errors
}

for (const theme of THEMES) {
  for (const shape of SHAPES) {
    test(`visual themes-four ${theme} / ${shape}`, async ({ page }) => {
      await page.goto(`${THEMES_FOUR}?theme=${theme}&shape=${shape}&freeze=1`)
      await waitDone(page)
      await page.waitForTimeout(400)
      const stage = page.locator('#stage')
      await expect(stage).toHaveScreenshot(`themes-four-${theme}-${shape}.png`, {
        maxDiffPixelRatio: 0.03,
      })
    })
  }
}

test('style-playground: theme switch keeps rebuildCount 0', async ({ page }) => {
  const errors = await noPageErrors(page)
  await page.goto(PLAYGROUND)
  await waitDone(page)
  const before = await page.evaluate(() => window.stylePlayground.getTelemetry())
  expect(before.rebuildCount).toBe(0)
  await page.selectOption('#theme', 'dark')
  await page.waitForTimeout(200)
  const after = await page.evaluate(() => window.stylePlayground.getTelemetry())
  expect(after.rebuildCount).toBe(0)
  expect(after.styleEpoch).toBeGreaterThan(before.styleEpoch)
  expect(errors).toEqual([])
})

test('style-playground: JSON export/import round-trip', async ({ page }) => {
  await page.goto(PLAYGROUND)
  await waitDone(page)
  const exported = await page.evaluate(() => window.stylePlayground.exportJson())
  await page.evaluate(() => {
    const v = window.stylePlayground.viewer
    v.updateStyle({ nodes: { fill: '#123456', shape: 'diamond' } })
    v.refreshStyles()
  })
  await page.evaluate((json) => window.stylePlayground.importJson(json), exported)
  const again = await page.evaluate(() => window.stylePlayground.exportJson())
  expect(JSON.parse(again)).toEqual(JSON.parse(exported))
})

test('style-playground: dataset switch remounts with rebuildCount 0', async ({ page }) => {
  await page.goto(PLAYGROUND)
  await waitDone(page)
  await page.selectOption('#dataset', 'concept-graph')
  await page.waitForFunction(() => window.stylePlayground.getTelemetry().focusId === 'a')
  const tel = await page.evaluate(() => window.stylePlayground.getTelemetry())
  expect(tel.rebuildCount).toBe(0)
})

test('code-explorer loads Spring graph', async ({ page }) => {
  const errors = await noPageErrors(page)
  await page.goto(CODE_EXPLORER)
  await waitDone(page)
  const mounted = await page.evaluate(() => window.codeExplorerDemo.viewer.getDiagnostics().mountedNodeCount)
  expect(mounted).toBeGreaterThan(1500)
  expect(errors).toEqual([])
})

test('tree-of-life: custom renderer and leaf images', async ({ page }) => {
  const errors = await noPageErrors(page)
  await page.goto(TREE)
  await waitDone(page)
  await page.waitForTimeout(500)
  const stats = await page.evaluate(() => ({
    custom: window.treeOfLifeDemo.customRendererMounted(),
    images: document.querySelectorAll('#stage image').length,
  }))
  expect(stats.custom).toBeGreaterThan(0)
  expect(stats.images).toBeGreaterThan(0)
  expect(errors).toEqual([])
})

test('multi-instance: destroying A leaves B interactive', async ({ page }) => {
  const errors = await noPageErrors(page)
  await page.goto(MULTI)
  await waitDone(page)
  await page.click('#a-destroy')
  await page.click('#b-focus-c')
  await page.waitForFunction(() => window.multiInstanceDemo.viewerB.getFocusId() === 'c')
  const ids = await page.evaluate(() => ({
    a: document.querySelector('#stage-a')?.getAttribute('data-poincare-instance') ?? null,
    b: document.querySelector('#stage-b')?.getAttribute('data-poincare-instance'),
  }))
  expect(ids.a).toBeNull()
  expect(ids.b).toBeTruthy()
  expect(errors).toEqual([])
})

declare global {
  interface Window {
    stylePlayground: {
      viewer: { getDiagnostics: () => { rebuildCount: number; styleEpoch: number }; getFocusId: () => string }
      getTelemetry: () => { rebuildCount: number; styleEpoch: number; focusId: string; selection: number }
      exportJson: () => string
      importJson: (json: string) => void
    }
    codeExplorerDemo: { viewer: { getDiagnostics: () => { mountedNodeCount: number } } }
    treeOfLifeDemo: { customRendererMounted: () => number }
    multiInstanceDemo: { viewerB: { getFocusId: () => string } }
  }
}