import { test, expect } from '@playwright/test'

async function waitGalleryReady(page: import('@playwright/test').Page, slug: string) {
  await page.goto(`/gallery/${slug}/`)
  await page.waitForSelector('[data-demo-shell][data-demo-ready="true"]', { timeout: 120_000 })
  await page.waitForSelector('[data-poincare-scale-slider]', { timeout: 30_000 })
}

async function expectSliderDoesNotOverlapStage(page: import('@playwright/test').Page) {
  const layout = await page.evaluate(() => {
    const stage = document.querySelector('[data-stage]')
    const slider = document.querySelector('[data-poincare-scale-slider]')
    if (!stage || !slider) return null
    const s = stage.getBoundingClientRect()
    const l = slider.getBoundingClientRect()
    return { stage: { x: s.x, right: s.right, width: s.width }, slider: { x: l.x } }
  })
  expect(layout).not.toBeNull()
  expect(layout!.slider.x).toBeGreaterThanOrEqual(layout!.stage.x + layout!.stage.width - 0.5)
}

test.describe('scale slider', () => {
  test('gallery tree-of-life shows vertical slider', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 })
    await waitGalleryReady(page, 'tree-of-life')
    await expect(page.locator('[data-poincare-scale-slider]')).toBeVisible()
    const stageWidth = await page.locator('[data-stage]').evaluate((el) => el.clientWidth)
    expect(stageWidth).toBeGreaterThanOrEqual(450)
    await expectSliderDoesNotOverlapStage(page)
  })

  for (const width of [1280, 1440, 1920]) {
    test(`slider does not overlap disk at ${width}px (gallery + playground)`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 })
      await waitGalleryReady(page, 'tree-of-life')
      await expectSliderDoesNotOverlapStage(page)

      await page.goto('/playground/')
      await page.waitForSelector('[data-playground-shell][data-playground-ready="true"]', {
        timeout: 120_000,
      })
      await expect(page.locator('[data-poincare-scale-slider]')).toBeVisible()
      const stageWidth = await page.locator('[data-stage]').evaluate((el) => el.clientWidth)
      expect(stageWidth).toBeGreaterThanOrEqual(450)
      await expectSliderDoesNotOverlapStage(page)
    })
  }

  test('playground slider changes scale', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 })
    await page.goto('/playground/')
    await page.waitForSelector('[data-playground-shell][data-playground-ready="true"]', {
      timeout: 120_000,
    })
    await expect(page.locator('[data-poincare-scale-slider]')).toBeVisible()

    const getScale = () =>
      page.evaluate(() => {
        const range = document.querySelector<HTMLInputElement>('.poincare-scale-slider__range')!
        return Number(range.getAttribute('aria-valuenow'))
      })

    const before = await getScale()
    const range = page.locator('.poincare-scale-slider__range')
    await range.evaluate((el) => {
      const input = el as HTMLInputElement
      input.value = '0.85'
      input.dispatchEvent(new Event('input', { bubbles: true }))
    })
    await expect.poll(getScale).not.toBe(before)
  })

  test('zoom in/out and reset buttons', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 })
    await waitGalleryReady(page, 'code-explorer')
    const ariaBefore = await page.locator('.poincare-scale-slider__range').getAttribute('aria-valuenow')
    await page.getByRole('button', { name: 'Zoom in' }).click()
    await expect
      .poll(() => page.locator('.poincare-scale-slider__range').getAttribute('aria-valuenow'))
      .not.toBe(ariaBefore)
    await page.getByRole('button', { name: 'Reset scale to fit' }).click()
    await expect(page.locator('.poincare-scale-slider__range')).toHaveAttribute('aria-valuenow', /.*/)
  })

  test('wheel syncs slider aria-valuenow', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 })
    await waitGalleryReady(page, 'movie-universe')
    const ariaBefore = await page.locator('.poincare-scale-slider__range').getAttribute('aria-valuenow')
    const stage = page.locator('[data-stage]')
    const box = await stage.boundingBox()
    expect(box).toBeTruthy()
    await page.mouse.move(box!.x + box!.width / 2, box!.y + box!.height / 2)
    await page.mouse.wheel(0, -300)
    await expect
      .poll(() => page.locator('.poincare-scale-slider__range').getAttribute('aria-valuenow'))
      .not.toBe(ariaBefore)
  })

  test('fullscreen keeps slider visible', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 })
    await waitGalleryReady(page, 'tree-of-life')
    await page.locator('[data-fullscreen]').click()
    await page.waitForFunction(() => !!document.fullscreenElement)
    await expect(page.locator('[data-poincare-scale-slider]')).toBeVisible()
    await page.evaluate(() => document.exitFullscreen())
  })

  test('code-explorer hub toggle preserves aria-valuenow', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 })
    await waitGalleryReady(page, 'code-explorer')
    const range = page.locator('.poincare-scale-slider__range')
    await range.evaluate((el) => {
      const input = el as HTMLInputElement
      input.value = '0.75'
      input.dispatchEvent(new Event('input', { bubbles: true }))
    })
    const ariaPinned = await range.getAttribute('aria-valuenow')
    const hubs = page.locator('[data-spring-hubs]')
    await hubs.check()
    await hubs.uncheck()
    await expect(range).toHaveAttribute('aria-valuenow', ariaPinned!)
  })

  test('ai-models filter remount keeps slider visible and user scale', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 })
    await waitGalleryReady(page, 'ai-models')
    await expectSliderDoesNotOverlapStage(page)

    const range = page.locator('.poincare-scale-slider__range')
    await range.evaluate((el) => {
      const input = el as HTMLInputElement
      input.value = '0.78'
      input.dispatchEvent(new Event('input', { bubbles: true }))
    })
    const ariaPinned = await range.getAttribute('aria-valuenow')
    await page.locator('[data-ai-weight="open"]').check()
    await page.waitForSelector('[data-demo-shell][data-demo-ready="true"]', { timeout: 120_000 })
    await expect(page.locator('[data-poincare-scale-slider]')).toBeVisible()
    await expectSliderDoesNotOverlapStage(page)
    await expect(range).toHaveAttribute('aria-valuenow', ariaPinned!)
  })

  test('formula-1 era remount keeps slider visible and user scale', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 })
    await waitGalleryReady(page, 'formula-1')
    await expectSliderDoesNotOverlapStage(page)

    const range = page.locator('.poincare-scale-slider__range')
    await range.evaluate((el) => {
      const input = el as HTMLInputElement
      input.value = '0.8'
      input.dispatchEvent(new Event('input', { bubbles: true }))
    })
    const ariaPinned = await range.getAttribute('aria-valuenow')
    await page.locator('[data-f1-era]').selectOption('2009-2021')
    await page.waitForSelector('[data-demo-shell][data-demo-ready="true"]', { timeout: 120_000 })
    await expect(page.locator('[data-poincare-scale-slider]')).toBeVisible()
    await expectSliderDoesNotOverlapStage(page)
    await expect(range).toHaveAttribute('aria-valuenow', ariaPinned!)
  })

  test('home embed has no scale slider', async ({ page }) => {
    await page.goto('/')
    await page.waitForSelector('[data-poincare-embed][data-poincare-ready="true"]', { timeout: 90_000 })
    await expect(page.locator('[data-poincare-scale-slider]')).toHaveCount(0)
  })
})