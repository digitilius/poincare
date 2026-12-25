import { test, expect, type Page } from '@playwright/test'

const DOC_ROUTES = [
  '/docs/',
  '/docs/getting-started/',
  '/docs/concepts/',
  '/docs/api/',
  '/docs/examples/',
  '/licensing/',
] as const

const FORBIDDEN_DATASET =
  /(spring-core-classes|tree-of-life|movie-universe|formula-1|ai-models)\.graph\.json/

async function attachErrorCollectors(page: Page) {
  const errors: string[] = []
  const pageErrors: string[] = []
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text())
  })
  page.on('pageerror', (err) => pageErrors.push(String(err)))
  return { errors, pageErrors }
}

test.describe('Documentation and licensing routes', () => {
  test.use({ viewport: { width: 1280, height: 800 } })

  for (const route of DOC_ROUTES) {
    test(`${route} returns 200 without console errors and without gallery datasets`, async ({ page }) => {
      const { errors, pageErrors } = await attachErrorCollectors(page)
      const requests: string[] = []
      page.on('request', (req) => requests.push(req.url()))

      const response = await page.goto(route)
      expect(response?.status()).toBe(200)
      await expect(page.locator('h1').first()).toBeVisible()

      expect(requests.some((u) => FORBIDDEN_DATASET.test(u))).toBe(false)
      expect(pageErrors).toEqual([])
      expect(errors).toEqual([])
    })
  }

  test('docs sidebar highlights and top nav Docs is active', async ({ page }) => {
    await page.goto('/docs/concepts/')
    await expect(page.locator('.docs-sidebar a[aria-current="page"]')).toHaveText('Concepts')
    await expect(page.locator('.site-nav a[href="/docs/"]')).toHaveAttribute('aria-current', 'page')
  })

  test('copy-code buttons copy snippet text', async ({ page, context, browserName }) => {
    test.skip(browserName !== 'chromium', 'Clipboard read/write permissions are only exercised in Chromium CI.')
    await context.grantPermissions(['clipboard-read', 'clipboard-write'])
    await page.goto('/docs/getting-started/')
    const block = page.locator('[data-code-block]').first()
    await block.locator('[data-copy-code]').click()
    await expect(block.locator('[data-copy-code]')).toHaveText('Copied')
    const clipboard = await page.evaluate(() => navigator.clipboard.readText())
    expect(clipboard.length).toBeGreaterThan(10)
  })

  test('/docs/api anchor navigation scrolls to symbol section', async ({ page }) => {
    await page.goto('/docs/api/')
    await page.locator('.docs-toc a[href="#poincare-viewer"]').click()
    await expect(page.locator('#poincare-viewer')).toBeInViewport()
  })

  test('theme toggle on documentation pages', async ({ page }) => {
    await page.goto('/docs/')
    const btn = page.locator('[data-theme-toggle]')
    const before = await page.evaluate(() => document.documentElement.getAttribute('data-theme'))
    await btn.click()
    const after = await page.evaluate(() => document.documentElement.getAttribute('data-theme'))
    expect(after).not.toBe(before)
  })

  test('/licensing does not describe the library as open source', async ({ page }) => {
    await page.goto('/licensing/')
    const text = (await page.locator('main').innerText()).toLowerCase()
    const openSourceClaims = text.match(/\bis open source\b|\bopen-source software\b/g) ?? []
    expect(openSourceClaims).toEqual([])
    await expect(page.locator('[data-licensing-summary]')).toContainText('source-available')
    await expect(page.locator('[data-licensing-summary]')).toContainText('not')
  })
})