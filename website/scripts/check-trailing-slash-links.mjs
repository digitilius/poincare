import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, resolve } from 'node:path'

const dist = resolve(import.meta.dirname, '../dist')

const STATIC_FILE =
  /\.(svg|png|ico|html|json|xml|txt|webmanifest|css|js|mjs|woff2?|map)$/i

const STATIC_PREFIXES = ['/_astro/', '/data/']

function isExemptPath(pathPart) {
  if (pathPart === '/' || pathPart === '') return true
  if (STATIC_PREFIXES.some((p) => pathPart.startsWith(p))) return true
  if (pathPart === '/robots.txt' || pathPart === '/sitemap-index.xml') return true
  if (/^\/favicon/i.test(pathPart) || pathPart === '/poincare-favicon.svg') return true
  if (pathPart === '/apple-touch-icon.png') return true
  if (STATIC_FILE.test(pathPart)) return true
  return false
}

function hrefPath(href) {
  const raw = href.trim()
  if (!raw || raw.startsWith('#')) return null
  if (/^[a-z][a-z0-9+.-]*:/i.test(raw) || raw.startsWith('//')) return null
  if (!raw.startsWith('/')) return null
  const noHash = raw.split('#')[0]
  const pathOnly = noHash.split('?')[0]
  return pathOnly || '/'
}

function collectHtmlFiles(dir, files = []) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name)
    if (statSync(full).isDirectory()) collectHtmlFiles(full, files)
    else if (name.endsWith('.html')) files.push(full)
  }
  return files
}

const hrefRe = /<a\b[^>]*\shref\s*=\s*("([^"]*)"|'([^']*)')/gi
const violations = []

for (const file of collectHtmlFiles(dist)) {
  const html = readFileSync(file, 'utf8')
  let m
  while ((m = hrefRe.exec(html)) !== null) {
    const href = m[2] ?? m[3]
    const pathPart = hrefPath(href)
    if (pathPart === null) continue
    if (isExemptPath(pathPart)) continue
    if (!pathPart.endsWith('/')) {
      violations.push({ file, href })
    }
  }
}

if (violations.length > 0) {
  console.error('Internal page links without trailing slash:')
  for (const v of violations) {
    console.error(`  ${v.file}: ${v.href}`)
  }
  process.exit(1)
}

console.log('check-trailing-slash-links: OK')