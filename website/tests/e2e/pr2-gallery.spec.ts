import { test, expect } from '@playwright/test'

const GALLERY_DATASETS = [
  'spring-framework.graph.json',
  'tree-of-life.graph.json',
  'movie-universe.graph.json',
]

test.describe('Gallery PR2', () => {
  test('gallery index links to all demos with counts', async ({ page }) => {
    await page.goto('/gallery')
    await expect(page.locator('h1')).toHaveText('Gallery')
    for (const slug of ['tree-of-life', 'code-explorer', 'movie-universe']) {
      await expect(page.locator(`a[href="/gallery/${slug}"]`).first()).toBeVisible()
    }
    await expect(page.getByText(/\d+ nodes/)).toHaveCount(3)
  })

  test('home does not request gallery dataset JSON', async ({ page }) => {
    const requests: string[] = []
    page.on('request', (req) => requests.push(req.url()))
    await page.goto('/')
    await page.waitForSelector('[data-poincare-embed][data-poincare-ready="true"]', { timeout: 90_000 })
    for (const file of GALLERY_DATASETS) {
      expect(requests.some((u) => u.includes(file))).toBe(false)
    }
  })

  for (const slug of ['tree-of-life', 'code-explorer', 'movie-universe'] as const) {
    test(`${slug} demo loads and navigates`, async ({ page }) => {
      const errors: string[] = []
      const pageErrors: string[] = []
      page.on('console', (msg) => {
        if (msg.type() === 'error') errors.push(msg.text())
      })
      page.on('pageerror', (err) => pageErrors.push(String(err)))

      await page.goto(`/gallery/${slug}`)
      await page.waitForSelector('[data-demo-shell][data-demo-ready="true"]', { timeout: 120_000 })
      await page.waitForSelector('[data-demo-shell] svg', { timeout: 60_000 })

      const before = await page.locator('[data-focus-panel]').innerText()
      const node = page.locator('[data-demo-shell] svg .caption[data-poincare-node-id]').first()
      await expect(node).toBeVisible({ timeout: 60_000 })
      await node.click({ force: true })
      await expect(page.locator('[data-focus-panel]')).not.toHaveText(before, { timeout: 30_000 })

      const search = page.locator('[data-search-input]')
      await search.fill('a')
      await search.fill(slug === 'code-explorer' ? 'AbstractApplicationContext' : 'a')
      const resultBtn = page.locator('[data-search-results] button').first()
      if (await resultBtn.isVisible().catch(() => false)) {
        await resultBtn.click()
      }

      await page.locator('[data-history-back]').click()
      await page.locator('[data-history-forward]').click()

      const download = page.locator('a[download][href$=".graph.json"]')
      const href = await download.getAttribute('href')
      expect(href).toBeTruthy()
      const res = await page.request.get(href!)
      expect(res.status()).toBe(200)

      expect(pageErrors).toEqual([])
      expect(errors).toEqual([])
    })
  }

  test('tree-of-life semantic zoom toggle', async ({ page }) => {
    await page.goto('/gallery/tree-of-life')
    await page.waitForSelector('[data-demo-ready="true"]', { timeout: 120_000 })
    const box = page.locator('[data-tol-semantic]')
    await box.uncheck()
    await box.check()
  })

  test('code-explorer hubs toggle', async ({ page }) => {
    await page.goto('/gallery/code-explorer')
    await page.waitForSelector('[data-demo-ready="true"]', { timeout: 120_000 })
    const hubs = page.locator('[data-spring-hubs]')
    await hubs.uncheck()
    await expect(hubs).not.toBeChecked()
    await hubs.check()
  })

  test('movie-universe type filter remounts viewer', async ({ page }) => {
    await page.goto('/gallery/movie-universe')
    await page.waitForSelector('[data-demo-ready="true"]', { timeout: 120_000 })
    await page.locator('[data-movie-type="actor"]').uncheck()
    await page.waitForSelector('[data-demo-ready="true"]', { timeout: 120_000 })
    await page.locator('[data-movie-type="actor"]').check()
    await page.waitForSelector('[data-demo-ready="true"]', { timeout: 120_000 })
  })
})