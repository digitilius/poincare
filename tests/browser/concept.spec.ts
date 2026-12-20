import { test, expect } from '@playwright/test'

test('concept graph mount and mutual edges', async ({ page }) => {
  await page.goto('http://127.0.0.1:4175/')
  await page.waitForFunction(() => document.body.dataset.done === '1')

  expect(
    await page.evaluate(() =>
      (window as unknown as { conceptDemo: { viewer: { getDiagnostics: () => { mountedNodeCount: number } } } }).conceptDemo.viewer.getDiagnostics()
        .mountedNodeCount,
    ),
  ).toBe(4)

  const hoodA = await page.evaluate(() =>
    (window as unknown as { conceptDemo: { viewer: { getNeighborhood: () => { both: unknown[] } } } }).conceptDemo.viewer.getNeighborhood(),
  )
  expect(hoodA.both.length).toBeGreaterThan(0)

  await page.evaluate(() =>
    (window as unknown as { conceptDemo: { viewer: { focus: (id: string) => Promise<unknown> } } }).conceptDemo.viewer.focus('x'),
  )
  await page.waitForFunction(() => {
    const v = (window as unknown as {
      conceptDemo: {
        viewer: { getFocusId: () => string; getDiagnostics: () => { rebuildCount: number; lastMechanism: string | null } }
      }
    }).conceptDemo.viewer
    return v.getFocusId() === 'x' && v.getDiagnostics().rebuildCount === 1 && v.getDiagnostics().lastMechanism === 'c-rebuild'
  })
})