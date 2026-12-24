import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, resolve } from 'node:path'

const dist = resolve(import.meta.dirname, '../dist')
const indexHtml = readFileSync(join(dist, 'index.html'), 'utf8')

const springFqcn = /org\.springframework\./
const galleryDatasets = [
  /spring-framework\.graph\.json/,
  /tree-of-life\.graph\.json/,
  /movie-universe\.graph\.json/,
  /formula-1\.graph\.json/,
  /ai-models\.graph\.json/,
]

if (springFqcn.test(indexHtml)) {
  console.error('Home index.html contains Spring FQCN references')
  process.exit(1)
}
for (const re of galleryDatasets) {
  if (re.test(indexHtml)) {
    console.error(`Home index.html references gallery dataset: ${re}`)
    process.exit(1)
  }
}

function walkAssets(dir) {
  let bytes = 0
  for (const name of readdirSync(dir)) {
    const p = join(dir, name)
    const st = statSync(p)
    if (st.isDirectory()) bytes += walkAssets(p)
    else if (/\.(js|mjs)$/.test(name)) bytes += st.size
  }
  return bytes
}

const assetsDir = join(dist, '_astro')
if (statSync(assetsDir).isDirectory()) {
  const totalJs = walkAssets(assetsDir)
  if (totalJs > 800_000) {
    console.warn(`Warning: total _astro JS is ${totalJs} bytes (soft budget check)`)
  }
}

console.log('check-home-bundle: OK')