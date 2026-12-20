#!/usr/bin/env node
/**
 * Headless Chromium benchmark: Spike 4 (star-tree-temp@ee4f622) vs Poincaré spring-spike4.
 * Viewport 1280×960. Writes reports/baseline-spike4.json and reports/poincare-v0.1.json.
 */
import { chromium } from '@playwright/test'
import { spawn, execSync } from 'node:child_process'
import { mkdir, writeFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { setTimeout as sleep } from 'node:timers/promises'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const reportsDir = join(root, 'reports')
const VIEWPORT = { width: 1280, height: 960 }
const SPIKE_COMMIT = 'ee4f622af43d9f5c394fd54b2afd441c3f3727dd'
const AAC = 'org.springframework.context.support.AbstractApplicationContext'
const ARAC = 'org.springframework.context.support.AbstractRefreshableApplicationContext'
const DLBF = 'org.springframework.beans.factory.support.DefaultListableBeanFactory'

const STAR = process.env.STAR_TREE_ROOT || '/tmp/poincare-refs/star-tree-temp'
const SPIKE_PORT = 4180
const POIN_PORT = 4173

function run(cmd, cwd = root) {
  execSync(cmd, { cwd, stdio: 'inherit' })
}

async function waitUrl(url, ms = 180_000) {
  const t0 = Date.now()
  while (Date.now() - t0 < ms) {
    try {
      const r = await fetch(url)
      if (r.ok) return
    } catch {
      /* retry */
    }
    await sleep(500)
  }
  throw new Error(`timeout waiting for ${url}`)
}

function ensureStarTree() {
  if (!existsSync(join(STAR, 'package.json'))) {
    run(`git clone https://github.com/stasmakarov/star-tree-temp.git ${STAR}`)
    run(`git checkout ${SPIKE_COMMIT}`, STAR)
    run('npm ci', STAR)
    run('npm run build', STAR)
    run('npm run spike4:build', STAR)
    return
  }
  const built = existsSync(join(STAR, 'docs/spike4/dist/harness/main.js'))
  if (!built) {
    run('npm run build', STAR)
    run('npm run spike4:build', STAR)
  }
}

function spawnProc(cmd, args, cwd) {
  return spawn(cmd, args, { cwd, stdio: 'inherit' })
}

async function measureSpike4(page) {
  const url = `http://127.0.0.1:${SPIKE_PORT}/docs/spike4/harness/index.html?mode=code&edges=focus&hubs=hide&labels=priority&nodes=all`
  await page.goto(url)
  await page.waitForFunction(
    () => document.body.getAttribute('data-spike4-done') === '1',
    { timeout: 180_000 },
  )
  const initial = await page.evaluate(() => ({
    initialMountMs: window.spike4Results?.mount?.modeCMountMs,
    mountedVertexCount: window.spike4Results?.mountedVertexCount,
    rebuildCount: window.spike4.getRebuildCount(),
    focusId: window.spike4.getFocusId(),
  }))
  const nav = async (id) => {
    const t0 = Date.now()
    const sample = await page.evaluate(async (target) => {
      const s = await window.spike4.navigate(target)
      return {
        ms: s.ms,
        gotoSettleMs: s.gotoSettleMs,
        mechanism: window.spike4.getLastMechanism(),
        rebuildCount: window.spike4.getRebuildCount(),
        renderedCenterDistance: s.renderedCenterDistance,
        visibleNodes: window.spike4Results?.mount?.visibleNodes,
        visibleEdgePaths: (() => {
          const stage = document.querySelector('.poincare-viewer') || document.body
          return stage.querySelectorAll('g.graph-edges path, [id$="-graph-edges"] path').length
        })(),
      }
    }, id)
    return { target: id, wallMs: Date.now() - t0, ...sample }
  }
  const toArac = await nav(ARAC)
  const toDlbf = await nav(DLBF)
  return {
    source: `star-tree-temp@${SPIKE_COMMIT}`,
    viewport: `${VIEWPORT.width}x${VIEWPORT.height}`,
    initialMountMs: initial.initialMountMs,
    mountedVertexCount: initial.mountedVertexCount,
    rebuildCountAfterMount: initial.rebuildCount,
    focusId: initial.focusId,
    transitions: { aacToArac: toArac, aacToDlbf: toDlbf },
    continuityRetention: toArac.renderedCenterDistance != null && toArac.renderedCenterDistance < 0.05,
  }
}

async function measurePoincare(page) {
  const url = `http://127.0.0.1:${POIN_PORT}/?edges=focus&hubs=hide&labels=priority&nodes=all`
  await page.goto(url)
  await page.waitForFunction(() => document.body.getAttribute('data-poincare-done') === '1', { timeout: 180_000 })
  const initial = await page.evaluate(() => ({
    initialMountMs: window.poincareResults?.initialMountMs,
    mountedVertexCount: window.poincareResults?.mountedVertexCount,
    rebuildCount: window.poincareResults?.rebuildCount,
    focusId: window.poincareResults?.focusId,
  }))
  const nav = async (id) => {
    const t0 = Date.now()
    const sample = await page.evaluate(async (target) => {
      const t1 = performance.now()
      const result = await window.poincareDemo.navigate(target)
      const d = window.poincareDemo
      return {
        ms: performance.now() - t1,
        mechanism: d.getLastMechanism(),
        rebuildCount: d.getRebuildCount(),
        mountedVertexCount: d.getMountedCount(),
        visibleEdgePaths: (() => {
          const stage = document.querySelector('.poincare-viewer') || document.body
          return stage.querySelectorAll('g.graph-edges path, [id$="-graph-edges"] path').length
        })(),
        renderedCenterDistance: result?.renderedCenterDistance ?? null,
      }
    }, id)
    const wallMs = Date.now() - t0
    return { target: id, wallMs, ...sample }
  }
  await page.goto(url)
  await page.waitForFunction(() => document.body.getAttribute('data-poincare-done') === '1', { timeout: 180_000 })
  const toArac = await nav(ARAC)
  const toDlbf = await nav(DLBF)
  return {
    package: '@digitilius/poincare@0.1.0',
    hypertree: 'b0fd56441df9d8aa2b4dab170c35d52bc7b32daf',
    viewport: `${VIEWPORT.width}x${VIEWPORT.height}`,
    initialMountMs: initial.initialMountMs,
    mountedVertexCount: initial.mountedVertexCount,
    rebuildCountAfterMount: initial.rebuildCount,
    focusId: initial.focusId,
    transitions: { aacToArac: toArac, aacToDlbf: toDlbf },
    continuityRetention:
      toArac.renderedCenterDistance != null && toArac.renderedCenterDistance < 0.05,
  }
}

async function main() {
  await mkdir(reportsDir, { recursive: true })
  run('npm run build', root)

  ensureStarTree()
  const spikeServer = spawnProc('node', ['serve.mjs', String(SPIKE_PORT)], join(STAR, 'test'))
  const poinServer = spawnProc('npx', ['vite', 'demos/spring-spike4', '--port', String(POIN_PORT), '--strictPort', '--host', '127.0.0.1'], root)

  try {
    await waitUrl(`http://127.0.0.1:${SPIKE_PORT}/docs/spike4/harness/index.html`)
    await waitUrl(`http://127.0.0.1:${POIN_PORT}/`)

    const browser = await chromium.launch()
    const context = await browser.newContext({ viewport: VIEWPORT })
    const page = await context.newPage()

    const baseline = await measureSpike4(page)
    const poincare = await measurePoincare(page)

    await browser.close()

    await writeFile(join(reportsDir, 'baseline-spike4.json'), JSON.stringify(baseline, null, 2))
    await writeFile(join(reportsDir, 'poincare-v0.1.json'), JSON.stringify(poincare, null, 2))
    console.log('Wrote reports/baseline-spike4.json and reports/poincare-v0.1.json')
  } finally {
    spikeServer.kill()
    poinServer.kill()
  }
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})