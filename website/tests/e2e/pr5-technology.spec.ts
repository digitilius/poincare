import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { test, expect, type Page } from '@playwright/test'

const TECH_ROUTES = [
  '/technology/',
  '/technology/mathematics/',
  '/technology/mathematics/why-hyperbolic-geometry/',
  '/technology/mathematics/poincare-disk-model/',
  '/technology/mathematics/mobius-transformations/',
  '/technology/mathematics/hyperbolic-tessellations/',
  '/technology/mathematics/models-of-hyperbolic-space/',
  '/technology/mathematics/trees-graphs-hyperbolic-space/',
  '/technology/algorithms/',
  '/technology/history/',
] as const

const MATH_ARTICLE_ROUTES = TECH_ROUTES.filter(
  (r) => r.includes('/mathematics/') && r !== '/technology/mathematics/',
)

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

function walkAstro(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) walkAstro(p, out)
    else if (name.endsWith('.astro')) out.push(p)
  }
  return out
}

test.describe('Technology routes', () => {
  test.use({ viewport: { width: 1280, height: 800 } })

  for (const route of TECH_ROUTES) {
    test(`${route} returns 200 without console errors or gallery datasets`, async ({ page }) => {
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

  for (const route of MATH_ARTICLE_ROUTES) {
    test(`${route} renders KaTeX markup`, async ({ page }) => {
      await page.goto(route)
      await expect(page.locator('.katex').first()).toBeVisible({ timeout: 15_000 })
    })
  }

  test('tech figure canvases preserve logical aspect ratio at 1280×800', async ({ page }) => {
    const cases = [
      { route: '/technology/mathematics/models-of-hyperbolic-space/', logicalW: 640, logicalH: 440 },
      { route: '/technology/mathematics/poincare-disk-model/', logicalW: 640, logicalH: 360 },
      { route: '/technology/mathematics/why-hyperbolic-geometry/', logicalW: 640, logicalH: 360 },
    ] as const
    for (const { route, logicalW, logicalH } of cases) {
      await page.goto(route)
      const delta = await page.evaluate(
        ({ logicalW, logicalH }) => {
          const canvas = document.querySelector('[data-tech-canvas]')
          if (!(canvas instanceof HTMLCanvasElement)) return null
          const r = canvas.getBoundingClientRect()
          return Math.abs(r.width / r.height - logicalW / logicalH)
        },
        { logicalW, logicalH },
      )
      expect(delta).not.toBeNull()
      expect(delta!).toBeLessThan(0.02)
    }
  })

  test('technology illustrations mount on representative pages', async ({ page }) => {
    await page.goto('/technology/mathematics/poincare-disk-model/')
    await expect(page.locator('[data-tech-illustration-ready="true"]').first()).toBeVisible({ timeout: 10_000 })

    await page.goto('/technology/mathematics/models-of-hyperbolic-space/')
    const modelsCanvas = page.locator('[data-testid="tech-illustration-hyperbolic-models"] canvas')
    await expect(modelsCanvas).toBeVisible()
    const box = await modelsCanvas.boundingBox()
    expect(box).toBeTruthy()
    await modelsCanvas.click({ position: { x: box!.width * 0.28, y: box!.height * 0.32 } })
    await expect(page.locator('[data-tech-illustration-ready="true"]')).toBeVisible()

    await page.goto('/technology/mathematics/mobius-transformations/')
    await expect(page.locator('[data-interactive-logo] canvas')).toBeVisible()

    await page.goto('/technology/mathematics/trees-graphs-hyperbolic-space/')
    await page.waitForSelector('[data-poincare-embed][data-poincare-ready="true"]', { timeout: 90_000 })
  })

  test('prefers-reduced-motion on technology pages does not error', async ({ page }) => {
    const { errors, pageErrors } = await attachErrorCollectors(page)
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.goto('/technology/mathematics/why-hyperbolic-geometry/')
    await expect(page.locator('[data-tech-illustration-ready="true"]').first()).toBeVisible()
    expect(pageErrors).toEqual([])
    expect(errors).toEqual([])
  })

  test('technology sidebar and top nav Technology active', async ({ page }) => {
    await page.goto('/technology/algorithms/')
    await expect(page.locator('.docs-sidebar a[aria-current="page"]')).toHaveText('Algorithms')
    await expect(page.locator('.site-nav a[href="/technology/"]')).toHaveAttribute('aria-current', 'page')
  })

  test('light and dark themes keep readable body text on /technology', async ({ page }) => {
    await page.goto('/technology/')
    const readContrast = () =>
      page.evaluate(() => {
        const body = document.querySelector('.docs-content')
        if (!body) return null
        const color = getComputedStyle(body).color
        const bg = getComputedStyle(document.body).backgroundColor
        const parse = (s: string) => {
          const m = s.match(/[\d.]+/g)
          if (!m || m.length < 3) return null
          return [+m[0], +m[1], +m[2]] as const
        }
        const fg = parse(color)
        const bk = parse(bg)
        if (!fg || !bk) return null
        const lum = (c: readonly [number, number, number]) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]
        return Math.abs(lum(fg) - lum(bk))
      })
    const lightDiff = await readContrast()
    expect(lightDiff).not.toBeNull()
    expect(lightDiff!).toBeGreaterThan(30)

    await page.locator('[data-theme-toggle]').click()
    const darkDiff = await readContrast()
    expect(darkDiff).not.toBeNull()
    expect(darkDiff!).toBeGreaterThan(30)
  })

  test('technology pages render without literal backticks in main prose', async ({ page }) => {
    await page.goto('/technology/algorithms/')
    const text = await page.locator('.docs-content').first().innerText()
    expect(text.includes('`')).toBe(false)

    const root = resolve(import.meta.dirname, '../../src/pages/technology')
    const files = walkAstro(root)
    const offenders: string[] = []
    for (const file of files) {
      const lines = readFileSync(file, 'utf8').split('\n')
      let inFrontmatter = false
      for (const line of lines) {
        if (line.trim() === '---') {
          inFrontmatter = !inFrontmatter
          continue
        }
        if (inFrontmatter) continue
        if (line.includes('`')) offenders.push(`${file}: ${line.trim()}`)
      }
    }
    expect(offenders).toEqual([])
  })
})