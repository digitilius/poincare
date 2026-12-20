import { test, expect } from '@playwright/test'

test('hierarchy smoke', async ({ page }) => {
  await page.goto('http://127.0.0.1:4174/')
  await page.waitForFunction(() => document.body.dataset.done === '1', { timeout: 60_000 })
  await page.evaluate(() =>
    (window as unknown as { hierarchyDemo: { viewer: { focus: (id: string) => Promise<void> } } }).hierarchyDemo.viewer.focus('cto'),
  )
  await page.waitForFunction(() => {
    const v = (window as unknown as {
      hierarchyDemo: { viewer: { getFocusId: () => string; getDiagnostics: () => { lastMechanism: string | null; rebuildCount: number } } }
    }).hierarchyDemo.viewer
    return v.getFocusId() === 'cto' && v.getDiagnostics().rebuildCount === 0
  })
  await page.evaluate(() =>
    (window as unknown as { hierarchyDemo: { viewer: { back: () => Promise<void> } } }).hierarchyDemo.viewer.back(),
  )
  await page.waitForFunction(() => {
    const v = (window as unknown as { hierarchyDemo: { viewer: { getFocusId: () => string } } }).hierarchyDemo.viewer
    return v.getFocusId() === 'ceo'
  })
  expect(
    await page.evaluate(() =>
      (window as unknown as { hierarchyDemo: { viewer: { getDiagnostics: () => { lastMechanism: string | null } } } }).hierarchyDemo.viewer.getDiagnostics().lastMechanism,
    ),
  ).toBe('c-goto')
})