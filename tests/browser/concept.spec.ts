import { test, expect } from '@playwright/test'

test('concept graph component remount', async ({ page }) => {
  await page.goto('http://localhost:4175/')
  await page.waitForFunction(() => document.body.dataset.done === '1')
  await page.evaluate(() =>
    (window as unknown as { conceptDemo: { viewer: { focus: (id: string) => Promise<void> } } }).conceptDemo.viewer.focus('x'),
  )
  await page.waitForFunction(() => {
    const v = (window as unknown as {
      conceptDemo: {
        viewer: { getFocusId: () => string; getDiagnostics: () => { rebuildCount: number; lastMechanism: string | null } }
      }
    }).conceptDemo.viewer
    return v.getFocusId() === 'x' && v.getDiagnostics().rebuildCount === 1
  })
  const hood = await page.evaluate(() =>
    (window as unknown as { conceptDemo: { viewer: { getNeighborhood: () => { both: unknown[] } } } }).conceptDemo.viewer.getNeighborhood(),
  )
  expect(hood.both.length).toBeGreaterThanOrEqual(0)
})