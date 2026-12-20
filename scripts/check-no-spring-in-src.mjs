#!/usr/bin/env node
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'

const root = join(import.meta.dirname, '..', 'src')
const forbidden = [/spring/i, /\bjava\b/i, /springframework/i]

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) walk(p, out)
    else if (/\.ts$/.test(name)) out.push(p)
  }
  return out
}

let failed = false
for (const file of walk(root)) {
  const text = readFileSync(file, 'utf8')
  for (const re of forbidden) {
    if (re.test(text)) {
      console.error(`${file}: forbidden pattern ${re}`)
      failed = true
    }
  }
}
if (failed) process.exit(1)
console.log('check-no-spring-in-src: ok')