import { test, expect } from '@playwright/test'

test.describe('PR 1 website', () => {
  test('Home mounts PoincareViewer and navigates on node click', async ({ page }) => {
    const errors: string[] = []
    const pageErrors: string[] = []
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text())
    })
    page.on('pageerror', (err) => pageErrors.push(String(err)))

    const requests: string[] = []
    page.on('request', (req) => requests.push(req.url()))

    await page.goto('/')
    await page.waitForSelector('[data-poincare-embed][data-poincare-ready="true"]', { timeout: 90_000 })
    await page.waitForSelector('[data-poincare-embed] svg', { timeout: 90_000 })

    expect(requests.some((u) => u.includes('spring-framework.graph.json'))).toBe(false)

    const beforeFocus = await page.locator('[data-focus-label]').innerText()
    const neighborBtn = page.locator('[data-neighbor-list] button').first()
    await expect(neighborBtn).toBeVisible()
    await neighborBtn.click()
    await expect(page.locator('[data-focus-label]')).not.toHaveText(beforeFocus)

    expect(pageErrors).toEqual([])
    expect(errors).toEqual([])
  })

  test('Interactive logo pointer, keyboard, and reduced motion', async ({ page }) => {
    const errors: string[] = []
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text())
    })

    await page.goto('/')
    const logoRoot = page.locator('[data-interactive-logo]').first()
    const canvas = logoRoot.locator('canvas')

    await canvas.focus()
    await page.keyboard.press('ArrowRight')
    await expect(logoRoot).toHaveAttribute('data-logo-animating', 'true')
    await page.waitForFunction(
      () => document.querySelector('[data-interactive-logo]')?.getAttribute('data-logo-animating') === 'false',
      undefined,
      { timeout: 10_000 },
    )

    const box = await canvas.boundingBox()
    expect(box).toBeTruthy()
    await page.mouse.move(box!.x + box!.width * 0.62, box!.y + box!.height * 0.48)
    await page.waitForFunction(
      () => document.querySelector('[data-interactive-logo]')?.getAttribute('data-logo-animating') === 'false',
      undefined,
      { timeout: 10_000 },
    )

    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.keyboard.press('ArrowDown')
    await expect(logoRoot).toHaveAttribute('data-logo-animating', 'false')

    expect(errors).toEqual([])
  })

  test('theme toggle persists', async ({ page }) => {
    await page.goto('/')
    const btn = page.locator('[data-theme-toggle]')
    const before = await page.evaluate(() => document.documentElement.getAttribute('data-theme'))
    await btn.click()
    const after = await page.evaluate(() => document.documentElement.getAttribute('data-theme'))
    expect(after).not.toBe(before)
    await page.reload()
    const stored = await page.evaluate(() => document.documentElement.getAttribute('data-theme'))
    expect(stored).toBe(after)
  })

  test('/brand and /404 render without console errors', async ({ page }) => {
    const errors: string[] = []
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text())
    })
    await page.goto('/brand')
    await expect(page.locator('h1')).toHaveText('Brand')
    await page.goto('/404.html')
    await expect(page.locator('h1')).toHaveText('Page not found')
    expect(errors).toEqual([])
  })

  test('no horizontal overflow at 320px', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 })
    await page.goto('/')
    const overflow = await page.evaluate(() => {
      const doc = document.documentElement
      return doc.scrollWidth > doc.clientWidth + 1
    })
    expect(overflow).toBe(false)
  })
})