import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { test, expect, type Page } from '@playwright/test'

const SITE_ORIGIN = 'https://poincare.digitilius.online'
const DIST_ROOT = resolve(import.meta.dirname, '../../dist')

const FORBIDDEN_GALLERY_DATASET =
  /(spring-core-classes|spring-framework|tree-of-life|movie-universe)\.graph\.json/

function distHtmlRoutes(distRoot: string): string[] {
  const routes: string[] = []
  const walk = (dir: string, prefix: string) => {
    for (const name of readdirSync(dir)) {
      const full = join(dir, name)
      const st = statSync(full)
      if (st.isDirectory()) {
        if (name === '_astro') continue
        walk(full, prefix ? `${prefix}/${name}` : `/${name}`)
      } else if (name.endsWith('.html')) {
        const stem = name.slice(0, -'.html'.length)
        if (stem === 'index') routes.push(prefix || '/')
        else if (!prefix) routes.push(`/${stem}`)
        // Other standalone .html files under public/ are assets, not site routes.
      }
    }
  }
  walk(distRoot, '')
  return [...new Set(routes)].sort()
}

const BUILT_ROUTES = distHtmlRoutes(DIST_ROOT)

function isLightRoute(route: string): boolean {
  return (
    route === '/' ||
    route === '/licensing' ||
    route.startsWith('/docs') ||
    route.startsWith('/technology')
  )
}

async function attachErrorCollectors(page: Page) {
  const errors: string[] = []
  const pageErrors: string[] = []
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text())
  })
  page.on('pageerror', (err) => pageErrors.push(String(err)))
  return { errors, pageErrors }
}

async function waitForRouteReady(page: Page, route: string) {
  if (route === '/') {
    await page.waitForSelector('[data-poincare-embed][data-poincare-ready="true"]', { timeout: 90_000 })
    return
  }
  if (route.startsWith('/gallery/') && route !== '/gallery') {
    await page.waitForSelector('[data-demo-shell][data-demo-ready="true"]', { timeout: 120_000 })
    return
  }
  if (route.startsWith('/technology/mathematics/') && route !== '/technology/mathematics') {
    const embed = await page.locator('[data-poincare-embed]').count()
    if (embed > 0) {
      await page.waitForSelector('[data-poincare-embed][data-poincare-ready="true"]', { timeout: 90_000 })
    } else if ((await page.locator('[data-tech-illustration-ready]').count()) > 0) {
      await page.waitForSelector('[data-tech-illustration-ready="true"]', { timeout: 15_000 })
    }
  }
}

async function assertSeoHead(page: Page, route: string) {
  const title = await page.locator('title').textContent()
  expect(title?.trim().length).toBeGreaterThan(0)

  const description = await page.locator('meta[name="description"]').getAttribute('content')
  expect(description?.trim().length).toBeGreaterThan(10)

  const canonical = await page.locator('link[rel="canonical"]').getAttribute('href')
  expect(canonical).toBe(new URL(route, SITE_ORIGIN).href)

  await expect(page.locator('meta[property="og:title"]')).toHaveAttribute('content', title!)
  await expect(page.locator('meta[property="og:description"]')).toHaveAttribute('content', description!)
  await expect(page.locator('meta[property="og:type"]')).toHaveAttribute('content', 'website')
  await expect(page.locator('meta[property="og:url"]')).toHaveAttribute('content', canonical!)
  await expect(page.locator('meta[property="og:site_name"]')).toHaveAttribute('content', 'Digitilius Poincaré')
  await expect(page.locator('meta[name="twitter:card"]')).toHaveAttribute('content', 'summary')

  await expect(page.locator('link[rel="icon"][href="/favicon.ico"]')).toHaveCount(1)
  await expect(page.locator('link[rel="icon"][href="/favicon-32.png"]')).toHaveCount(1)
  await expect(page.locator('link[rel="icon"][href="/poincare-favicon.svg"]')).toHaveCount(1)
}

test.describe('PR6 final QA — built routes', () => {
  test.use({ viewport: { width: 1280, height: 800 } })

  test('dist route inventory is non-empty', () => {
    expect(BUILT_ROUTES.length).toBeGreaterThan(10)
  })

  for (const route of BUILT_ROUTES) {
    test(`${route} — HTTP 200, static content, SEO, zero errors`, async ({ page }) => {
      const { errors, pageErrors } = await attachErrorCollectors(page)
      const requests: string[] = []
      page.on('request', (req) => requests.push(req.url()))

      const response = await page.goto(route)
      expect(response?.status()).toBe(200)

      const mainText = await page.locator('main, [id="main"] .docs-content, #main.prose').first().innerText()
      expect(mainText.trim().length).toBeGreaterThan(0)

      await waitForRouteReady(page, route)

      if (isLightRoute(route)) {
        expect(requests.some((u) => FORBIDDEN_GALLERY_DATASET.test(u))).toBe(false)
      }

      await assertSeoHead(page, route)

      const titles = await page.locator('title').allTextContents()
      expect(new Set(titles.map((t) => t.trim())).size).toBe(1)

      expect(pageErrors).toEqual([])
      expect(errors).toEqual([])
    })
  }

  test('unknown route returns 404', async ({ page }) => {
    const response = await page.goto('/nonexistent-route-404')
    expect(response?.status()).toBe(404)
    await expect(page.locator('h1')).toContainText(/not found/i)
  })

  test('skip link is present and works on focus and activation', async ({ page }) => {
    await page.goto('/')
    const skip = page.locator('a.skip-link')
    await expect(skip).toHaveAttribute('href', '#main')
    await skip.focus()
    await expect(skip).toBeFocused()
    const topAfterFocus = await skip.evaluate((el) => getComputedStyle(el).top)
    expect(Number.parseFloat(topAfterFocus)).toBeGreaterThan(-50)
    await skip.click()
    await expect(page).toHaveURL(/#main$/)
    await expect(page.locator('#main')).toBeVisible()
  })

  test('prefers-reduced-motion on home runs without errors', async ({ page }) => {
    const { errors, pageErrors } = await attachErrorCollectors(page)
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.goto('/')
    await page.waitForSelector('[data-poincare-embed][data-poincare-ready="true"]', { timeout: 90_000 })
    expect(pageErrors).toEqual([])
    expect(errors).toEqual([])
  })

  test('docs, licensing, and technology have no horizontal overflow below 768px', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 })
    const sample = [
      '/docs/getting-started',
      '/licensing',
      '/technology/mathematics/models-of-hyperbolic-space',
    ]
    for (const route of sample) {
      await page.goto(route)
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1)
      expect(overflow, route).toBe(false)
    }
  })
})

test.describe('PR6 final QA — sitemap and robots', () => {
  test('robots.txt references sitemap and allows crawling', () => {
    const robots = readFileSync(join(DIST_ROOT, 'robots.txt'), 'utf8')
    expect(robots).toContain('User-agent:')
    expect(robots).toContain(`Sitemap: ${SITE_ORIGIN}/sitemap-index.xml`)
  })

  test('sitemap lists every public HTML route except /404', () => {
    const indexPath = join(DIST_ROOT, 'sitemap-index.xml')
    expect(statSync(indexPath).isFile()).toBe(true)
    const indexXml = readFileSync(indexPath, 'utf8')
    const childMatch = indexXml.match(/<loc>([^<]+sitemap-[^<]+\.xml)<\/loc>/)
    expect(childMatch).toBeTruthy()
    const childName = childMatch![1].replace(SITE_ORIGIN, '').replace(/^\//, '')
    const childXml = readFileSync(join(DIST_ROOT, childName), 'utf8')
    const normPath = (p: string) => (p === '/' || p === '' ? '/' : p.replace(/\/$/, ''))
    const locs = [...childXml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => normPath(new URL(m[1]).pathname))

    const publicRoutes = BUILT_ROUTES.filter((r) => r !== '/404').map((r) => normPath(r))
    for (const route of publicRoutes) {
      expect(locs, `missing sitemap entry for ${route}`).toContain(route)
    }
    expect(locs.some((p) => p === '/404')).toBe(false)
  })

  test('canonical titles are unique across built routes', async ({ browser }) => {
    const page = await browser.newPage()
    const seen = new Map<string, string>()
    for (const route of BUILT_ROUTES.filter((r) => r !== '/404')) {
      await page.goto(route)
      const title = (await page.locator('title').textContent())?.trim() ?? ''
      const prev = seen.get(title)
      expect(prev, `duplicate title "${title}" on ${route} and ${prev}`).toBeUndefined()
      seen.set(title, route)
    }
    await page.close()
  })
})