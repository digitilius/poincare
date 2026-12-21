#!/usr/bin/env node
/**
 * 5-mode styling benchmark on Spring code-explorer (1280×960 Chromium).
 * Three samples per mode; writes reports/poincare-styling-bench.json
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
const SAMPLES_PER_MODE = 3

function run(cmd, cwd = root) {
  execSync(cmd, { cwd, stdio: 'inherit' })
}

function median(nums) {
  const sorted = nums.filter((n) => typeof n === 'number' && Number.isFinite(n)).sort((a, b) => a - b)
  if (!sorted.length) return null
  const mid = Math.floor(sorted.length / 2)
  return sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2
}

function medianFields(samples, keys) {
  const out = {}
  for (const key of keys) {
    out[key] = median(samples.map((s) => s[key]))
  }
  return out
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

async function measureSample(page, mode, sampleIndex) {
  const url = `http://127.0.0.1:${PORT}/?bench=1&mode=${mode}&sample=${sampleIndex}`
  page.setDefaultTimeout(240_000)
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 240_000 })
  await page.waitForFunction(() => document.body.dataset.benchReady === '1', { timeout: 240_000 })

  const boot = await page.evaluate(() => window.poincareStylingBench.bootSnapshot())
  if (boot.rendererErrorCount > 0) {
    throw new Error(`mode ${mode} sample ${sampleIndex}: rendererErrorCount=${boot.rendererErrorCount}`)
  }

  const aacToArac = await page.evaluate((id) => window.poincareStylingBench.navigate(id), ARAC)
  const aracToDlbf = await page.evaluate((id) => window.poincareStylingBench.navigate(id), DLBF)
  const theme = await page.evaluate(() => window.poincareStylingBench.themeSwitchAndResolve())

  const finalSnap = await page.evaluate(() => {
    const v = window.codeExplorerDemo.countVisible()
    return {
      rebuildCount: window.poincareStylingBench.getDiagnostics().rebuildCount,
      visibleNodes: v.nodes,
      visibleEdges: v.edges,
      rendererErrorCount: window.poincareStylingBench.bootSnapshot().rendererErrorCount,
    }
  })

  if (finalSnap.rendererErrorCount > 0) {
    throw new Error(`mode ${mode} sample ${sampleIndex}: renderer errors after navigation`)
  }

  return {
    sampleIndex,
    initialMountMs: boot.initialMountMs,
    aacToAracMs: aacToArac.ms,
    aracToDlbfMs: aracToDlbf.ms,
    themeSwitchMs: theme.themeSwitchMs,
    styleResolveMs: theme.styleResolveMs,
    rafIntervalP50Ms: theme.rafIntervalP50Ms,
    rafIntervalP95Ms: theme.rafIntervalP95Ms,
    rebuildCount: finalSnap.rebuildCount,
    visibleNodes: finalSnap.visibleNodes,
    visibleEdges: finalSnap.visibleEdges,
    mountedVertexCount: boot.mountedVertexCount,
    rendererErrorCount: boot.rendererErrorCount,
  }
}

async function measureMode(page, mode) {
  const samples = []
  for (let i = 0; i < SAMPLES_PER_MODE; i++) {
    console.log(`  sample ${i + 1}/${SAMPLES_PER_MODE}`)
    samples.push(await measureSample(page, mode, i))
  }
  const medianKeys = [
    'initialMountMs',
    'aacToAracMs',
    'aracToDlbfMs',
    'themeSwitchMs',
    'styleResolveMs',
    'rafIntervalP50Ms',
    'rafIntervalP95Ms',
    'visibleNodes',
    'visibleEdges',
  ]
  return {
    mode,
    samples,
    median: medianFields(samples, medianKeys),
    rebuildCount: samples.at(-1)?.rebuildCount ?? 0,
    mountedVertexCount: samples[0]?.mountedVertexCount,
    rendererErrorCount: Math.max(...samples.map((s) => s.rendererErrorCount)),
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
      console.log(`  median initialMountMs=${modes[mode].median.initialMountMs}`)
    }

    await browser.close()

    const payload = {
      package: '@digitilius/poincare@0.2.0',
      hypertree: 'b0fd56441df9d8aa2b4dab170c35d52bc7b32daf',
      viewport: `${VIEWPORT.width}x${VIEWPORT.height}`,
      graph: 'Spring Framework (1575 classes, H4 hubs hide, ~1555 mounted)',
      samplesPerMode: SAMPLES_PER_MODE,
      scenario: {
        initialFocus: AAC,
        transitions: ['AAC → ARAC', 'ARAC → DLBF', 'mid-session theme light+minimal'],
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