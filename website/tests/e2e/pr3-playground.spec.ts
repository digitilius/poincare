import { test, expect } from '@playwright/test'
import { writeFileSync, unlinkSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const CUSTOM_GRAPH = {
  nodes: [
    { id: 'pg-a', label: 'Playground A' },
    { id: 'pg-b', label: 'Playground B' },
  ],
  edges: [{ id: 'pg-ab', source: 'pg-a', target: 'pg-b', directed: true, relation: 'links' }],
}

function trackErrors(page: import('@playwright/test').Page) {
  const errors: string[] = []
  const pageErrors: string[] = []
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text())
  })
  page.on('pageerror', (err) => pageErrors.push(String(err)))
  return { errors, pageErrors }
}

test.describe('Playground (PR 3)', () => {
  test('default Hero preset loads without Spring fetch', async ({ page }) => {
    const { errors, pageErrors } = trackErrors(page)
    const requests: string[] = []
    page.on('request', (req) => requests.push(req.url()))

    await page.setViewportSize({ width: 1400, height: 900 })
    await page.goto('/playground/')
    await page.waitForSelector('[data-playground-shell][data-playground-ready="true"]', {
      timeout: 120_000,
    })
    await page.waitForSelector('[data-playground-shell] svg', { timeout: 60_000 })

    expect(requests.some((u) => u.includes('spring-framework.graph.json'))).toBe(false)
    expect(requests.some((u) => u.includes('formula-1.graph.json'))).toBe(false)
    expect(requests.some((u) => u.includes('ai-models.graph.json'))).toBe(false)

    const stageWidth = await page.locator('[data-stage]').evaluate((el) => el.clientWidth)
    expect(stageWidth).toBeGreaterThanOrEqual(450)

    await expect(page.locator('[data-loading]')).toBeHidden()
    expect(pageErrors).toEqual([])
    expect(errors).toEqual([])
  })

  test('focus, theme, shape, and view options', async ({ page }) => {
    const { errors, pageErrors } = trackErrors(page)
    await page.setViewportSize({ width: 1400, height: 900 })
    await page.goto('/playground/')
    await page.waitForSelector('[data-playground-ready="true"]', { timeout: 120_000 })
    await page.waitForSelector('[data-playground-shell] svg', { timeout: 60_000 })

    const before = await page.locator('[data-focus-panel]').innerText()
    const node = page.locator('[data-playground-shell] svg .caption[data-poincare-node-id]').first()
    await expect(node).toBeVisible({ timeout: 60_000 })
    await node.click({ force: true })
    await expect(page.locator('[data-focus-panel]')).not.toHaveText(before, { timeout: 30_000 })

    await page.locator('[data-theme-select]').selectOption('dark')
    await page.locator('[data-theme-select]').selectOption('minimal')
    await page.locator('[data-theme-select]').selectOption('classic')

    await page.locator('[data-style-shape]').selectOption('diamond')
    await page.locator('[data-style-shape]').selectOption('square')

    await page.locator('[data-opt-edges]').selectOption('tree')
    await page.locator('[data-opt-labels]').selectOption('off')
    await page.locator('[data-opt-edges]').selectOption('focus')
    await page.locator('[data-opt-labels]').selectOption('priority')

    expect(pageErrors).toEqual([])
    expect(errors).toEqual([])
  })

  test('inline JSON validation and custom graph mount', async ({ page }) => {
    const { errors, pageErrors } = trackErrors(page)
    await page.goto('/playground/')
    await page.waitForSelector('[data-playground-ready="true"]', { timeout: 120_000 })

    const textarea = page.locator('[data-graph-textarea]')
    await textarea.fill('{not-json')
    await page.locator('[data-apply-graph]').click()
    await expect(page.locator('[data-graph-error]')).toBeVisible()
    await expect(page.locator('[data-graph-error]')).not.toBeEmpty()
    await expect(page.locator('[data-playground-shell]')).toHaveAttribute('data-playground-ready', 'true')

    await textarea.fill(JSON.stringify(CUSTOM_GRAPH))
    await page.locator('[data-apply-graph]').click()
    await expect(page.locator('[data-graph-error]')).toBeHidden()
    await page.waitForSelector('[data-stage] svg .caption[data-poincare-node-id]', { timeout: 60_000 })
    await expect(page.locator('[data-focus-panel]')).toContainText('Playground A')

    expect(pageErrors).toEqual([])
    expect(errors).toEqual([])
  })

  test('file upload is client-only', async ({ page }) => {
    const { errors, pageErrors } = trackErrors(page)
  let posts = 0
  page.on('request', (req) => {
    if (req.method() === 'POST') posts += 1
  })

    const path = join(tmpdir(), `poincare-pg-${Date.now()}.json`)
    writeFileSync(path, JSON.stringify(CUSTOM_GRAPH))

    await page.goto('/playground/')
    await page.waitForSelector('[data-playground-ready="true"]', { timeout: 120_000 })

    await page.locator('[data-file-input]').setInputFiles(path)
    await expect(page.locator('[data-focus-panel]')).toContainText('Playground', { timeout: 60_000 })
    expect(posts).toBe(0)

    unlinkSync(path)
    expect(pageErrors).toEqual([])
    expect(errors).toEqual([])
  })

  test('preset switching destroys and remounts', async ({ page }) => {
    const { errors, pageErrors } = trackErrors(page)
    await page.goto('/playground/')
    await page.waitForSelector('[data-playground-ready="true"]', { timeout: 120_000 })

    await page.locator('[data-preset-select]').selectOption('hierarchy')
    await page.waitForSelector('[data-playground-ready="true"]', { timeout: 120_000 })
    await expect(page.locator('[data-focus-panel]')).toContainText('Root', { timeout: 60_000 })

    await page.locator('[data-preset-select]').selectOption('tree-of-life')
    await page.waitForSelector('[data-playground-ready="true"]', { timeout: 120_000 })
    await page.waitForSelector('[data-playground-shell] svg', { timeout: 60_000 })

    expect(pageErrors).toEqual([])
    expect(errors).toEqual([])
  })

  test('ai-models preset theme toggle keeps visible captions', async ({ page }) => {
    const { errors, pageErrors } = trackErrors(page)
    await page.setViewportSize({ width: 1280, height: 800 })
    await page.goto('/playground/')
    await page.waitForSelector('[data-playground-shell][data-playground-ready="true"]', {
      timeout: 120_000,
    })

    await page.locator('[data-preset-select]').selectOption('ai-models')
    await page.waitForSelector('[data-playground-shell][data-playground-ready="true"]', {
      timeout: 120_000,
    })

    const countCaptions = () =>
      page.evaluate(() => {
        const svg = document.querySelector('[data-playground-shell] svg')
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

    const baseline = await countCaptions()
    expect(baseline).toBeGreaterThanOrEqual(8)

    await page.evaluate(() => {
      document.documentElement.setAttribute('data-theme', 'dark')
      localStorage.setItem('poincare-site-theme', 'dark')
      window.dispatchEvent(new CustomEvent('poincare-site-theme', { detail: { theme: 'dark' } }))
    })
    await page.waitForTimeout(350)
    expect(await countCaptions()).toBeGreaterThanOrEqual(8)

    await page.evaluate(() => {
      document.documentElement.setAttribute('data-theme', 'light')
      localStorage.setItem('poincare-site-theme', 'light')
      window.dispatchEvent(new CustomEvent('poincare-site-theme', { detail: { theme: 'light' } }))
    })
    await page.waitForTimeout(350)
    expect(await countCaptions()).toBeGreaterThanOrEqual(8)

    expect(pageErrors).toEqual([])
    expect(errors).toEqual([])
  })

  test('style export/import and snippet updates', async ({ page }) => {
    const { errors, pageErrors } = trackErrors(page)
    await page.goto('/playground/')
    await page.waitForSelector('[data-playground-ready="true"]', { timeout: 120_000 })

    const snippetBefore = await page.locator('[data-init-snippet]').innerText()
    await page.locator('[data-theme-select]').selectOption('minimal')
    await expect(page.locator('[data-init-snippet]')).not.toHaveText(snippetBefore)

    await page.locator('[data-export-style]').click()
    const styleText = await page.locator('[data-style-json]').inputValue()
    expect(styleText).toContain('"version"')

    await page.locator('[data-style-shape]').selectOption('triangle')
    await page.locator('[data-import-style]').click()
    const styleAfter = await page.locator('[data-style-json]').inputValue()
    expect(styleAfter).toContain('"version"')

    expect(pageErrors).toEqual([])
    expect(errors).toEqual([])
  })
})