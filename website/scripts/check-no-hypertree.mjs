import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, resolve } from 'node:path'

const root = resolve(import.meta.dirname, '../src')
const forbidden = [/d3-hypertree/i, /\bHypertree\b/, /\bgotoNode\b/, /\bunitdisk\b/]

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name)
    const st = statSync(p)
    if (st.isDirectory()) walk(p, out)
    else if (/\.(ts|astro|js|mjs|mdx)$/.test(name)) out.push(p)
  }
  return out
}

const allowD3HypertreeDocs = new Set([
  resolve(root, 'pages/licensing.astro'),
  resolve(root, 'pages/docs/concepts.astro'),
  resolve(root, 'pages/technology/index.astro'),
  resolve(root, 'pages/technology/algorithms.astro'),
  resolve(root, 'pages/technology/history.astro'),
  resolve(root, 'pages/technology/mathematics/index.astro'),
])

function isTechnologyEditorial(file) {
  const rel = file.replace(/\\/g, '/')
  return rel.includes('/pages/technology/')
}

const hits = []
for (const file of walk(root)) {
  const text = readFileSync(file, 'utf8')
  for (const re of forbidden) {
    if (re.source === 'd3-hypertree' && allowD3HypertreeDocs.has(file)) continue
    if (isTechnologyEditorial(file) && /d3-hypertree|gotoNode/.test(re.source)) continue
    if (re.test(text)) {
      hits.push({ file, pattern: re.source })
    }
  }
}

if (hits.length) {
  console.error('Forbidden hypertree / internal API references under website/src/:')
  for (const h of hits) console.error(`  ${h.file}: ${h.pattern}`)
  process.exit(1)
}
console.log('check-no-hypertree: OK')