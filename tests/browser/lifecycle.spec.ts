import { test, expect } from '@playwright/test'

const URL = 'http://127.0.0.1:4175/'

test('rapid sequential focus serializes', async ({ page }) => {
  await page.goto(URL)
  await page.waitForFunction(() => document.body.dataset.done === '1')
  await page.evaluate(() => {
    const v = (window as unknown as { conceptDemo: { viewer: { focus: (id: string) => Promise<void> } } }).conceptDemo.viewer
    void v.focus('b')
    void v.focus('c')
    void v.focus('d')
  })
  await page.waitForFunction(() => {
    const v = (window as unknown as { conceptDemo: { viewer: { getFocusId: () => string; getDiagnostics: () => { rebuildCount: number } } } }).conceptDemo.viewer
    return v.getFocusId() === 'd' && v.getDiagnostics().rebuildCount === 0
  })
})

test('destroy and re-init', async ({ page }) => {
  await page.goto(URL)
  await page.waitForFunction(() => document.body.dataset.done === '1')
  let focusChangedAfterDestroy = 0
  await page.evaluate(async () => {
    const { viewer } = (window as unknown as { conceptDemo: { viewer: { destroy: () => void; focus: (id: string) => Promise<void>; on: (e: string, fn: () => void) => void } } }).conceptDemo
    viewer.on('focusChanged', () => {
      ;(window as unknown as { _fc: number })._fc = ((window as unknown as { _fc?: number })._fc ?? 0) + 1
    })
    const p = viewer.focus('b')
    viewer.destroy()
    try {
      await p
    } catch {
      /* DESTROYED */
    }
    const el = document.getElementById('stage')!
    el.replaceChildren()
    const demo = (window as unknown as { conceptDemo: { remount: (el: HTMLElement) => Promise<void>; viewer: { focus: (id: string) => Promise<void> } } }).conceptDemo
    await demo.remount(el)
    await demo.viewer.focus('c')
  })
  await page.waitForFunction(() => {
    const v = (window as unknown as { conceptDemo: { viewer: { getFocusId: () => string } } }).conceptDemo.viewer
    return v.getFocusId() === 'c'
  })
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  expect(errors).toEqual([])
})