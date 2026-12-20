import { test, expect } from '@playwright/test'

const URL = 'http://localhost:4173/?edges=focus&hubs=hide&labels=priority&nodes=all'
const AAC = 'org.springframework.context.support.AbstractApplicationContext'
const ARAC = 'org.springframework.context.support.AbstractRefreshableApplicationContext'
const DLBF = 'org.springframework.beans.factory.support.DefaultListableBeanFactory'

const waitDone = async (page: import('@playwright/test').Page) => {
  await page.goto(URL)
  await page.waitForFunction(
    () =>
      document.body.getAttribute('data-poincare-done') === '1' ||
      document.body.getAttribute('data-poincare-error') === '1',
    { timeout: 180_000 },
  )
  const err = await page.evaluate(() => document.body.getAttribute('data-poincare-error'))
  if (err) {
    throw new Error(await page.evaluate(() => String((window as unknown as { poincareResults?: { error?: string } }).poincareResults?.error)))
  }
}

test('spring spike4 smoke', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })

  await waitDone(page)
  const r = await page.evaluate(() => (window as unknown as { poincareResults: Record<string, unknown> }).poincareResults)
  expect(r.mountedVertexCount).toBe(1555)
  expect(r.rebuildCount).toBe(0)
  expect(r.focusId).toBe(AAC)

  await page.evaluate((id) => (window as unknown as { poincareDemo: { navigate: (x: string) => Promise<unknown> } }).poincareDemo.navigate(id), ARAC)
  await page.waitForFunction(
    (id) => (window as unknown as { poincareDemo: { getFocusId: () => string } }).poincareDemo.getFocusId() === id,
    ARAC,
    { timeout: 120_000 },
  )
  await page.evaluate(() => (window as unknown as { poincareDemo: { back: () => Promise<void> } }).poincareDemo.back())
  await page.waitForFunction((id) => (window as unknown as { poincareDemo: { getFocusId: () => string } }).poincareDemo.getFocusId() === id, AAC)
  expect(await page.evaluate(() => (window as unknown as { poincareDemo: { getLastMechanism: () => string } }).poincareDemo.getLastMechanism())).toBe('c-goto')
  expect(await page.evaluate(() => (window as unknown as { poincareDemo: { getRebuildCount: () => number } }).poincareDemo.getRebuildCount())).toBe(0)

  await page.fill('#search', 'DefaultListableBeanFactory')
  await page.keyboard.press('Enter')
  await page.waitForFunction((id) => (window as unknown as { poincareDemo: { getFocusId: () => string } }).poincareDemo.getFocusId() === id, DLBF, {
    timeout: 120_000,
  })

  const hood = await page.evaluate(() => (window as unknown as { poincareDemo: { getNeighborhood: () => { hiddenHubs: { label: string }[] } } }).poincareDemo.getNeighborhood())
  expect(hood.hiddenHubs.length).toBeGreaterThan(0)

  const neighbor = page.locator('#panel li button[data-node-id]:not([disabled])').first()
  await neighbor.click()
  await page.waitForFunction(() => (window as unknown as { poincareDemo: { canHistoryBack: () => boolean } }).poincareDemo.canHistoryBack())

  await page.selectOption('#sel-hubs', 'show')
  await page.waitForFunction(
    () => {
      const d = (window as unknown as { poincareDemo: { getMountedCount: () => number; getRebuildCount: () => number; getLastMechanism: () => string | null } }).poincareDemo
      return d.getMountedCount() === 1575 && d.getRebuildCount() === 1 && d.getLastMechanism() === 'c-rebuild'
    },
    { timeout: 120_000 },
  )

  await page.selectOption('#sel-hubs', 'hide')
  await page.waitForFunction(
    () => {
      const d = (window as unknown as { poincareDemo: { getMountedCount: () => number; getRebuildCount: () => number; getLastMechanism: () => string | null } }).poincareDemo
      return d.getMountedCount() === 1555 && d.getRebuildCount() === 2 && d.getLastMechanism() === 'c-rebuild'
    },
    { timeout: 120_000 },
  )

  expect(errors).toEqual([])
})