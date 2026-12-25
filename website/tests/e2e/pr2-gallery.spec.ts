import { test, expect } from '@playwright/test'

const GALLERY_DATASETS = [
  'spring-framework.graph.json',
  'tree-of-life.graph.json',
  'movie-universe.graph.json',
  'formula-1.graph.json',
  'ai-models.graph.json',
]

test.describe('Gallery PR2', () => {
  test('gallery index links to all demos with counts', async ({ page }) => {
    await page.goto('/gallery/')
    await expect(page.locator('h1')).toHaveText('Gallery')
    for (const slug of [
      'tree-of-life',
      'code-explorer',
      'movie-universe',
      'formula-1',
      'ai-models',
    ]) {
      await expect(page.locator(`a[href="/gallery/${slug}/"]`).first()).toBeVisible()
    }
    await expect(page.getByText(/\d+ nodes/)).toHaveCount(5)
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

  for (const slug of [
    'tree-of-life',
    'code-explorer',
    'movie-universe',
    'formula-1',
    'ai-models',
  ] as const) {
    test(`${slug} demo loads and navigates`, async ({ page }) => {
      const errors: string[] = []
      const pageErrors: string[] = []
      page.on('console', (msg) => {
        if (msg.type() === 'error') errors.push(msg.text())
      })
      page.on('pageerror', (err) => pageErrors.push(String(err)))

      await page.setViewportSize({ width: 1280, height: 800 })
      await page.goto(`/gallery/${slug}/`)
      await page.waitForSelector('[data-demo-shell][data-demo-ready="true"]', { timeout: 120_000 })
      await page.waitForSelector('[data-demo-shell] svg', { timeout: 60_000 })
      await expect(page.locator('[data-demo-shell] .demo-shell__loading')).toBeHidden()

      const stageWidth = await page.locator('[data-stage]').evaluate((el) => el.clientWidth)
      expect(stageWidth).toBeGreaterThanOrEqual(450)

      const focusBefore = (await page.locator('[data-focus-panel]').innerText()).split('\n')[0]
      const node =
        slug === 'ai-models'
          ? page.locator('[data-demo-shell] svg text.caption').filter({ hasText: /^Vision$/ })
          : page.locator('[data-demo-shell] svg .caption[data-poincare-node-id]').first()
      await expect(node).toBeVisible({ timeout: 60_000 })
      await node.click({ force: true })
      await expect
        .poll(async () => (await page.locator('[data-focus-panel]').innerText()).split('\n')[0])
        .not.toBe(focusBefore)

      const searchTerm =
        slug === 'code-explorer'
          ? 'BeanFactory'
          : slug === 'tree-of-life'
            ? 'Mammalia'
            : slug === 'formula-1'
              ? 'Alonso'
              : slug === 'ai-models'
                ? 'Claude'
                : 'Star'
      const focusPreSearch = (await page.locator('[data-focus-panel]').innerText()).split('\n')[0]
      await page.locator('[data-search-input]').fill(searchTerm)
      const resultBtn = page.locator('[data-search-results] button').first()
      await expect(resultBtn).toBeVisible({ timeout: 10_000 })
      await resultBtn.click()
      await expect
        .poll(async () => (await page.locator('[data-focus-panel]').innerText()).split('\n')[0])
        .not.toBe(focusPreSearch)

      const focusPreBack = (await page.locator('[data-focus-panel]').innerText()).split('\n')[0]
      await page.locator('[data-history-back]').click()
      await expect
        .poll(async () => (await page.locator('[data-focus-panel]').innerText()).split('\n')[0])
        .not.toBe(focusPreBack)

      const focusPreFwd = (await page.locator('[data-focus-panel]').innerText()).split('\n')[0]
      await page.locator('[data-history-forward]').click()
      await expect
        .poll(async () => (await page.locator('[data-focus-panel]').innerText()).split('\n')[0])
        .not.toBe(focusPreFwd)

      const download = page.locator('a[download][href$=".graph.json"]')
      const href = await download.getAttribute('href')
      expect(href).toBeTruthy()
      const res = await page.request.get(href!)
      expect(res.status()).toBe(200)

      expect(pageErrors).toEqual([])
      expect(errors).toEqual([])
    })
  }

  test('movie-universe initial focus is not a bare Q-ID', async ({ page }) => {
    await page.goto('/gallery/movie-universe/')
    await page.waitForSelector('[data-demo-ready="true"]', { timeout: 120_000 })
    const firstLine = (await page.locator('[data-focus-panel]').innerText()).split('\n')[0]?.trim() ?? ''
    expect(firstLine).not.toMatch(/^Q\d+$/)
  })

  test('movie-universe unchecking Movies shows hint without pageerror', async ({ page }) => {
    const pageErrors: string[] = []
    page.on('pageerror', (err) => pageErrors.push(String(err)))

    await page.goto('/gallery/movie-universe/')
    await page.waitForSelector('[data-demo-ready="true"]', { timeout: 120_000 })
    await page.locator('[data-movie-type="movie"]').uncheck()
    await expect(page.locator('[data-filter-hint]')).toBeVisible()
    await expect(page.locator('[data-filter-hint]')).toContainText(/Movies/i)
    expect(pageErrors).toEqual([])

    await page.locator('[data-movie-type="movie"]').check()
    await page.waitForSelector('[data-demo-ready="true"]', { timeout: 120_000 })
    await expect(page.locator('[data-demo-shell] svg')).toBeVisible()
    expect(pageErrors).toEqual([])
  })

  test('tree-of-life semantic zoom toggle', async ({ page }) => {
    await page.goto('/gallery/tree-of-life/')
    await page.waitForSelector('[data-demo-ready="true"]', { timeout: 120_000 })
    const box = page.locator('[data-tol-semantic]')
    await box.uncheck()
    await box.check()
  })

  test('code-explorer hubs toggle', async ({ page }) => {
    await page.goto('/gallery/code-explorer/')
    await page.waitForSelector('[data-demo-ready="true"]', { timeout: 120_000 })
    const hubs = page.locator('[data-spring-hubs]')
    await hubs.uncheck()
    await expect(hubs).not.toBeChecked()
    await hubs.check()
  })

  test('formula-1 drivers-only teammates renders graph', async ({ page }) => {
    await page.goto('/gallery/formula-1/')
    await page.waitForSelector('[data-demo-ready="true"]', { timeout: 120_000 })
    await page.locator('[data-f1-type="constructor"]').uncheck()
    await page.locator('[data-f1-layer="teammate"]').check()
    await page.waitForSelector('[data-demo-ready="true"]', { timeout: 120_000 })
    await expect(page.locator('[data-demo-shell] svg')).toBeVisible()
    const firstLine = (await page.locator('[data-focus-panel]').innerText()).split('\n')[0]?.trim() ?? ''
    expect(firstLine).toMatch(/Alonso|Hamilton|[A-Za-z]/)
  })

  test('formula-1 constructors-only shows became lineage focus', async ({ page }) => {
    await page.goto('/gallery/formula-1/')
    await page.waitForSelector('[data-demo-ready="true"]', { timeout: 120_000 })
    await page.locator('[data-f1-type="driver"]').uncheck()
    await page.waitForSelector('[data-demo-ready="true"]', { timeout: 120_000 })
    const focusText = await page.locator('[data-focus-panel]').innerText()
    expect(focusText).not.toContain('constructor:ags')
    await expect(page.locator('[data-demo-shell] svg')).toBeVisible()
  })

  test('formula-1 theme toggle after remount has no pageerror', async ({ page }) => {
    const pageErrors: string[] = []
    page.on('pageerror', (err) => pageErrors.push(String(err)))

    await page.goto('/gallery/formula-1/')
    await page.waitForSelector('[data-demo-ready="true"]', { timeout: 120_000 })
    await page.locator('[data-f1-era]').selectOption('2009-2021')
    await page.waitForSelector('[data-demo-ready="true"]', { timeout: 120_000 })
    await page.locator('[data-theme-toggle]').click()
    await page.waitForTimeout(300)
    await page.locator('[data-theme-toggle]').click()
    expect(pageErrors).toEqual([])
  })

  test('movie-universe theme toggle after filter remount has no pageerror', async ({ page }) => {
    const pageErrors: string[] = []
    page.on('pageerror', (err) => pageErrors.push(String(err)))

    await page.goto('/gallery/movie-universe/')
    await page.waitForSelector('[data-demo-ready="true"]', { timeout: 120_000 })
    await page.locator('[data-movie-type="director"]').uncheck()
    await page.waitForSelector('[data-demo-ready="true"]', { timeout: 120_000 })
    await page.locator('[data-theme-toggle]').click()
    await page.waitForTimeout(300)
    expect(pageErrors).toEqual([])
  })

  test('formula-1 era, layers, and entity filters remount without pageerror', async ({ page }) => {
    const pageErrors: string[] = []
    page.on('pageerror', (err) => pageErrors.push(String(err)))

    await page.goto('/gallery/formula-1/')
    await page.waitForSelector('[data-demo-ready="true"]', { timeout: 120_000 })
    await expect(page.locator('[data-poincare-scale-slider]')).toBeVisible()

    await page.locator('[data-f1-era]').selectOption('1994-2008')
    await page.waitForSelector('[data-demo-ready="true"]', { timeout: 120_000 })

    await page.locator('[data-f1-layer="teammate"]').check()
    await page.waitForSelector('[data-demo-ready="true"]', { timeout: 120_000 })

    await page.locator('[data-f1-type="constructor"]').uncheck()
    await page.locator('[data-f1-type="constructor"]').check()
    await page.waitForSelector('[data-demo-ready="true"]', { timeout: 120_000 })

    expect(pageErrors).toEqual([])
  })

  test('ai-models all capability layers off keeps viewer ready', async ({ page }) => {
    const pageErrors: string[] = []
    page.on('pageerror', (err) => pageErrors.push(String(err)))

    await page.setViewportSize({ width: 1280, height: 800 })
    await page.goto('/gallery/ai-models/')
    await page.waitForSelector('[data-demo-ready="true"]', { timeout: 120_000 })
    await expect(page.locator('[data-demo-shell] svg')).toBeVisible()

    for (const cap of ['reasoning', 'vision', 'audio', 'video', 'context1m']) {
      await page.locator(`[data-ai-cap="${cap}"]`).uncheck()
    }
    await page.waitForSelector('[data-demo-ready="true"]', { timeout: 120_000 })
    await expect(page.locator('[data-demo-shell] svg')).toBeVisible()
    await expect(page.locator('[data-demo-shell][data-demo-error="true"]')).toHaveCount(0)
    const stage = page.locator('[data-stage]')
    const transform = await stage.evaluate((el) => getComputedStyle(el).transform)
    expect(transform).not.toMatch(/matrix3d/)
    const perspective = await stage.evaluate(
      (el) => getComputedStyle(el.parentElement ?? el).perspective,
    )
    expect(perspective === 'none' || perspective === '').toBe(true)

    expect(pageErrors).toEqual([])
  })

  test('ai-models inspector shows formatted fields not description', async ({ page }) => {
    await page.goto('/gallery/ai-models/')
    await page.waitForSelector('[data-demo-ready="true"]', { timeout: 120_000 })
    const text = await page.locator('[data-focus-panel]').innerText()
    expect(text).toMatch(/Anthropic|Type:/i)
    expect(text.toLowerCase()).not.toContain('description')
    await page.locator('[data-search-input]').fill('Claude')
    await page.locator('[data-search-results] button').first().click()
    await expect
      .poll(async () => await page.locator('[data-focus-panel]').innerText())
      .toMatch(/OpenRouter id:|Modalities:/)
  })

  async function countAiModelsVisibleCaptions(page: import('@playwright/test').Page): Promise<number> {
    return page.evaluate(() => {
      const svg = document.querySelector('[data-demo-shell] svg')
      if (!svg) return 0
      return [...svg.querySelectorAll('text.caption')].filter((el) => {
        const t = el as SVGTextElement
        const text = (t.textContent ?? '').trim()
        if (!text) return false
        if (getComputedStyle(t).visibility === 'hidden') return false
        const opacity = Number.parseFloat(t.getAttribute('opacity') ?? getComputedStyle(t).opacity)
        return opacity > 0.12
      }).length
    })
  }

  test('ai-models theme toggle light → dark → light keeps caption count', async ({ page }) => {
    const pageErrors: string[] = []
    page.on('pageerror', (err) => pageErrors.push(String(err)))

    await page.setViewportSize({ width: 1280, height: 800 })
    await page.goto('/gallery/ai-models/')
    await page.waitForSelector('[data-demo-shell][data-demo-ready="true"]', { timeout: 120_000 })
    await expect(page.locator('[data-demo-shell] svg')).toBeVisible()

    const baseline = await countAiModelsVisibleCaptions(page)
    expect(baseline).toBeGreaterThanOrEqual(8)

    await page.locator('[data-theme-toggle]').click()
    await page.waitForTimeout(350)
    const afterDark = await countAiModelsVisibleCaptions(page)
    expect(afterDark).toBeGreaterThanOrEqual(Math.min(8, baseline))

    await page.locator('[data-theme-toggle]').click()
    await page.waitForTimeout(350)
    const afterLight = await countAiModelsVisibleCaptions(page)
    expect(afterLight).toBeGreaterThanOrEqual(Math.min(8, baseline))

    expect(pageErrors).toEqual([])
  })

  test('ai-models theme toggle after filter remount has no pageerror', async ({ page }) => {
    const pageErrors: string[] = []
    page.on('pageerror', (err) => pageErrors.push(String(err)))

    await page.goto('/gallery/ai-models/')
    await page.waitForSelector('[data-demo-ready="true"]', { timeout: 120_000 })
    await page.locator('[data-ai-cap="audio"]').uncheck()
    await page.waitForSelector('[data-demo-ready="true"]', { timeout: 120_000 })
    await page.locator('[data-theme-toggle]').click()
    await page.waitForTimeout(300)
    expect(pageErrors).toEqual([])
  })
})