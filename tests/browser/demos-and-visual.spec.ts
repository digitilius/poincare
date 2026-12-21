import { test, expect } from '@playwright/test'

const PLAYGROUND = 'http://localhost:4176/'
const THEMES_FOUR = 'http://localhost:4177/'
const CODE_EXPLORER = 'http://localhost:4178/'
const TREE = 'http://localhost:4179/'
const MULTI = 'http://localhost:4180/'

const THEMES = ['classic', 'light', 'dark', 'minimal'] as const
const SHAPES = ['circle', 'square', 'diamond', 'triangle', 'rounded-rect'] as const

/** Geometry-only snapshots (labels hidden); below min pairwise shape/theme diff on baselines. */
const VISUAL_TOLERANCE = { maxDiffPixelRatio: 0.00012, maxDiffPixels: 80 }

async function waitDone(page: import('@playwright/test').Page) {
  await page.waitForFunction(() => document.body.dataset.done === '1', { timeout: 180_000 })
}

function trackPageAndViewerErrors(page: import('@playwright/test').Page) {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text())
  })
  return errors
}

async function viewerErrors(page: import('@playwright/test').Page) {
  return page.evaluate(() => [...(window.__pncViewerErrors ?? [])])
}

async function prepareGeometrySnapshot(page: import('@playwright/test').Page) {
  await page.waitForTimeout(400)
  await page.waitForFunction(() => document.fonts.status === 'loaded')
  const captions = page.locator('#stage text.caption')
  await expect(captions.first()).toBeVisible({ timeout: 10_000 })
  expect(await captions.count()).toBeGreaterThan(0)
  await page.addStyleTag({
    content:
      '#stage text, #stage #labels, #stage text.caption, #stage rect.caption-background, #stage rect.caption-hover { visibility: hidden !important; }',
  })
}

for (const theme of THEMES) {
  for (const shape of SHAPES) {
    test(`visual themes-four ${theme} / ${shape}`, async ({ page }) => {
      await page.goto(`${THEMES_FOUR}?theme=${theme}&shape=${shape}&freeze=1`)
      await waitDone(page)
      await prepareGeometrySnapshot(page)
      const stage = page.locator('#stage')
      await expect(stage).toHaveScreenshot(`themes-four-${theme}-${shape}.png`, VISUAL_TOLERANCE)
    })
  }
}

test('style-playground: theme switch keeps rebuildCount 0', async ({ page }) => {
  const errors = trackPageAndViewerErrors(page)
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

test('style-playground: dataset switch keeps sidebar style after remount', async ({ page }) => {
  await page.goto(PLAYGROUND)
  await waitDone(page)
  await page.selectOption('#theme', 'minimal')
  await page.selectOption('#node-shape', 'diamond')
  await page.waitForTimeout(150)
  await page.selectOption('#dataset', 'concept-graph')
  await page.waitForFunction(() => window.stylePlayground.getTelemetry().focusId === 'a')
  const theme = await page.evaluate(() => window.stylePlayground.viewer.getTheme())
  const shape = await page.evaluate(() => window.stylePlayground.viewer.getStyle().nodes.shape)
  expect(theme).toBe('minimal')
  expect(shape).toBe('diamond')
})

test('style-playground: dataset switch remounts with rebuildCount 0', async ({ page }) => {
  await page.goto(PLAYGROUND)
  await waitDone(page)
  await page.selectOption('#dataset', 'concept-graph')
  await page.waitForFunction(() => window.stylePlayground.getTelemetry().focusId === 'a')
  const tel = await page.evaluate(() => window.stylePlayground.getTelemetry())
  expect(tel.rebuildCount).toBe(0)
})

test('code-explorer loads Spring graph with zero viewer errors', async ({ page }) => {
  trackPageAndViewerErrors(page)
  await page.goto(CODE_EXPLORER)
  await waitDone(page)
  await page.waitForTimeout(800)
  const mounted = await page.evaluate(() => window.codeExplorerDemo.viewer.getDiagnostics().mountedNodeCount)
  expect(mounted).toBeGreaterThan(1500)
  expect(await viewerErrors(page)).toEqual([])
})

test('tree-of-life: renderer, glyphs, and leaf images', async ({ page }) => {
  trackPageAndViewerErrors(page)
  await page.goto(TREE)
  await waitDone(page)
  await page.waitForTimeout(400)
  const beforeNav = await page.evaluate(() => ({
    glyphs: [...document.querySelectorAll('#stage .tol-taxa-glyph')].map((t) => t.textContent?.trim() ?? ''),
    rings: [...document.querySelectorAll('#stage .tol-taxa-ring')].map((r) => r.getAttribute('stroke') ?? ''),
    custom: window.treeOfLifeDemo.customRendererMounted(),
  }))
  expect(beforeNav.custom).toBeGreaterThan(0)
  expect(beforeNav.glyphs.some((g) => g.length > 0)).toBe(true)
  expect(beforeNav.rings.some((s) => s.length > 0)).toBe(true)

  await page.evaluate(() => window.treeOfLifeDemo.viewer.focus('hominidae'))
  await page.waitForTimeout(700)

  const afterNav = await page.evaluate(() => ({
    images: window.treeOfLifeDemo.visibleLeafImageCount(),
    imgVisible: [...document.querySelectorAll('#stage image.poincare-node-image')].filter(
      (img) => (img as SVGImageElement).style.display !== 'none',
    ).length,
  }))
  expect(afterNav.images).toBeGreaterThan(0)
  expect(afterNav.imgVisible).toBeGreaterThan(0)
  expect(await viewerErrors(page)).toEqual([])
})

test('multi-instance: destroying A leaves B interactive', async ({ page }) => {
  const errors = trackPageAndViewerErrors(page)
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
    __pncViewerErrors: string[]
    stylePlayground: {
      viewer: {
        getDiagnostics: () => { rebuildCount: number; styleEpoch: number }
        getTheme: () => string
        getStyle: () => { nodes: { shape: string } }
        getFocusId: () => string
      }
      getTelemetry: () => { rebuildCount: number; styleEpoch: number; focusId: string; selection: number }
      exportJson: () => string
      importJson: (json: string) => void
    }
    codeExplorerDemo: { viewer: { getDiagnostics: () => { mountedNodeCount: number } } }
    treeOfLifeDemo: { customRendererMounted: () => number; visibleLeafImageCount: () => number; viewer: { focus: (id: string) => Promise<unknown> } }
    multiInstanceDemo: { viewerB: { getFocusId: () => string } }
  }
}