#!/usr/bin/env node
/**
 * Compare all same-theme shape pairs and same-shape theme pairs on visual regression baselines.
 * Uses Playwright-compatible pixelmatch threshold (0.2).
 */
import fs from 'fs'
import path from 'path'
import { PNG } from 'pngjs'
import pixelmatch from 'pixelmatch'

const SNAP_DIR = path.join('tests/browser/demos-and-visual.spec.ts-snapshots')
const THEMES = ['classic', 'light', 'dark', 'minimal']
const SHAPES = ['circle', 'square', 'diamond', 'triangle', 'rounded-rect']
const THRESHOLD = 0.2

function load(theme, shape) {
  const file = path.join(SNAP_DIR, `themes-four-${theme}-${shape}-linux.png`)
  if (!fs.existsSync(file)) throw new Error(`missing baseline: ${file}`)
  return PNG.sync.read(fs.readFileSync(file))
}

function diffStats(a, b) {
  if (a.width !== b.width || a.height !== b.height) {
    throw new Error(`size mismatch ${a.width}x${a.height} vs ${b.width}x${b.height}`)
  }
  const w = a.width
  const h = a.height
  const diff = new PNG({ width: w, height: h })
  const pixels = pixelmatch(a.data, b.data, diff.data, w, h, { threshold: THRESHOLD })
  const total = w * h
  return { pixels, ratio: pixels / total, total }
}

function pairs(items) {
  const out = []
  for (let i = 0; i < items.length; i++) {
    for (let j = i + 1; j < items.length; j++) out.push([items[i], items[j]])
  }
  return out
}

const shapeRatios = []
const themeRatios = []

for (const theme of THEMES) {
  const imgs = SHAPES.map((shape) => ({ shape, img: load(theme, shape) }))
  for (const [a, b] of pairs(imgs)) {
    const { ratio, pixels } = diffStats(a.img, b.img)
    shapeRatios.push({ theme, a: a.shape, b: b.shape, ratio, pixels })
  }
}

for (const shape of SHAPES) {
  const imgs = THEMES.map((theme) => ({ theme, img: load(theme, shape) }))
  for (const [a, b] of pairs(imgs)) {
    const { ratio, pixels } = diffStats(a.img, b.img)
    themeRatios.push({ a: a.theme, b: b.theme, shape, ratio, pixels })
  }
}

const minShape = shapeRatios.reduce((m, r) => (r.ratio < m.ratio ? r : m))
const minTheme = themeRatios.reduce((m, r) => (r.ratio < m.ratio ? r : m))

const gateRatio = Number(process.env.VISUAL_MAX_DIFF_RATIO ?? 0.00012)
const gatePixels = Number(process.env.VISUAL_MAX_DIFF_PIXELS ?? 80)

/** Pair must differ by MORE than the gate on both axes so a wrong shape/theme fails snapshot compare. */
const shapeFail = shapeRatios.filter((r) => r.ratio <= gateRatio || r.pixels <= gatePixels)
const themeFail = themeRatios.filter((r) => r.ratio <= gateRatio || r.pixels <= gatePixels)

console.log(
  JSON.stringify(
    {
      gate: { maxDiffPixelRatio: gateRatio, maxDiffPixels: gatePixels },
      shapePairs: shapeRatios.length,
      themePairs: themeRatios.length,
      minShapePair: minShape,
      minThemePair: minTheme,
      shapePairsAboveGate: shapeRatios.length - shapeFail.length,
      themePairsAboveGate: themeRatios.length - themeFail.length,
    },
    null,
    2,
  ),
)

if (shapeFail.length > 0 || themeFail.length > 0) {
  console.error('Pairs at or below gate (would not catch regression):')
  for (const r of [...shapeFail, ...themeFail]) console.error(r)
  process.exit(1)
}