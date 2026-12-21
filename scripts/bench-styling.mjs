#!/usr/bin/env node
/**
 * 5-mode styling benchmark on Spring code-explorer (1280×960 Chromium).
 * Writes reports/poincare-styling-bench.json
 */
import { chromium } from '@playwright/test'
import { spawn, execSync } from 'node:child_process'
import { mkdir, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { setTimeout as sleep } from 'node:timers/promises'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const reportsDir = join(root, 'reports')
const VIEWPORT = { width: 1280, height: 960 }
const PORT = 4178
const AAC = 'org.springframework.context.support.AbstractApplicationContext'
const ARAC = 'org.springframework.context.support.AbstractRefreshableApplicationContext'
const DLBF = 'org.springframework.beans.factory.support.DefaultListableBeanFactory'
const MODES = ['A', 'B', 'C', 'D', 'E']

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

async function measureMode(page, mode) {
  page.setDefaultTimeout(240_000)
  await page.goto(`http://127.0.0.1:${PORT}/?bench=1`, { waitUntil: 'domcontentloaded', timeout: 240_000 })
  await page.waitForFunction(() => document.body.dataset.done === '1', { timeout: 240_000 })

  const initial = await page.evaluate(() => {
    const d = window.poincareStylingBench.getDiagnostics()
    const v = window.codeExplorerDemo.countVisible()
    return {
      initialMountMs: d.initialMountMs,
      rebuildCount: d.rebuildCount,
      visibleNodes: v.nodes,
      visibleEdges: v.edges,
    }
  })

  await page.evaluate((m) => window.poincareStylingBench.configure(m), mode)

  const toArac = await page.evaluate(async (id) => {
    const nav = await window.poincareStylingBench.navigate(id)
    const frames = await window.poincareStylingBench.sampleFrameStyleMs(420)
    const v = window.codeExplorerDemo.countVisible()
    return { ...nav, visibleNodes: v.nodes, visibleEdges: v.edges, frames }
  }, ARAC)

  const toDlbf = await page.evaluate(async (id) => {
    const nav = await window.poincareStylingBench.navigate(id)
    const v = window.codeExplorerDemo.countVisible()
    return { ...nav, visibleNodes: v.nodes, visibleEdges: v.edges }
  }, DLBF)

  const themeSwitchMs = await page.evaluate(() => {
    const ms1 = window.poincareStylingBench.switchTheme('light')
    const ms2 = window.poincareStylingBench.switchTheme('minimal')
    return ms1 + ms2
  })

  const styleResolveMs = await page.evaluate(() => window.poincareStylingBench.measureStyleResolve())

  return {
    mode,
    initialMountMs: initial.initialMountMs,
    aacToAracMs: toArac.ms,
    aacToDlbfMs: toDlbf.ms,
    themeSwitchMs,
    rebuildCount: toDlbf.rebuildCount,
    visibleNodes: toDlbf.visibleNodes,
    visibleEdges: toDlbf.visibleEdges,
    styleResolveMs,
    frameStyleMsP50: toArac.frames.p50,
    frameStyleMsP95: toArac.frames.p95,
    mountedVertexCount: await page.evaluate(() => window.poincareStylingBench.getDiagnostics().mountedNodeCount),
  }
}

async function main() {
  await mkdir(reportsDir, { recursive: true })
  run('npm run build', root)
  try {
    execSync(`lsof -ti:${PORT} | xargs -r kill`, { shell: true, stdio: 'ignore' })
  } catch {
    /* ignore */
  }

  const server = spawn('npx', ['vite', 'demos/code-explorer', '--port', String(PORT), '--strictPort', '--host', '127.0.0.1'], {
    stdio: 'ignore',
    cwd: root,
    detached: true,
  })

  try {
    await waitUrl(`http://127.0.0.1:${PORT}/`)
    const browser = await chromium.launch()
    const context = await browser.newContext({ viewport: VIEWPORT })
    const page = await context.newPage()

    const modes = {}
    for (const mode of MODES) {
      console.log(`Measuring mode ${mode}…`)
      modes[mode] = await measureMode(page, mode)
      console.log(`  mode ${mode} initialMountMs=${modes[mode].initialMountMs}`)
    }

    await browser.close()

    const payload = {
      package: '@digitilius/poincare@0.2.0',
      hypertree: 'b0fd56441df9d8aa2b4dab170c35d52bc7b32daf',
      viewport: `${VIEWPORT.width}x${VIEWPORT.height}`,
      graph: 'Spring Framework (1575 classes, H4 hubs hide, ~1555 mounted)',
      scenario: {
        initialFocus: AAC,
        transitions: ['AAC → ARAC', 'AAC → ARAC → DLBF', 'mid-session theme light+minimal'],
      },
      modes,
      recordedAt: new Date().toISOString(),
    }

    await writeFile(join(reportsDir, 'poincare-styling-bench.json'), JSON.stringify(payload, null, 2))
    console.log('Wrote reports/poincare-styling-bench.json')
  } finally {
    server.kill()
  }
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})