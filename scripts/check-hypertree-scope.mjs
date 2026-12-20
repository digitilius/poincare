#!/usr/bin/env node
/** Fail if d3-hypertree is imported outside src/adapter/. */
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'

const root = join(import.meta.dirname, '..')
const allowDir = join(root, 'src', 'adapter')

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name)
    const st = statSync(p)
    if (st.isDirectory()) walk(p, out)
    else if (name.endsWith('.ts') || name.endsWith('.tsx')) out.push(p)
  }
  return out
}

const offenders = []
for (const file of walk(join(root, 'src'))) {
  if (file.startsWith(allowDir)) continue
  const text = readFileSync(file, 'utf8')
  if (/from\s+['"]d3-hypertree['"]/.test(text) || /import\s*\(\s*['"]d3-hypertree['"]\s*\)/.test(text)) {
    offenders.push(file.slice(root.length + 1))
  }
}

if (offenders.length) {
  console.error('d3-hypertree imports must stay under src/adapter/:')
  for (const f of offenders) console.error('  ', f)
  process.exit(1)
}
console.log('check-hypertree-scope: ok')