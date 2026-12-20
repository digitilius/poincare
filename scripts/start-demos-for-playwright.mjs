#!/usr/bin/env node
import { spawn, execSync } from 'node:child_process'
import { setTimeout as sleep } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')

try {
  execSync('fuser -k 4173/tcp 4174/tcp 4175/tcp 2>/dev/null || true', { shell: true })
} catch {
  /* ignore */
}

execSync('npm run build', { stdio: 'inherit', cwd: root })

const demos = [
  ['demos/spring-spike4', '4173'],
  ['demos/hierarchy', '4174'],
  ['demos/concept-graph', '4175'],
]

const children = []
for (const [dir, port] of demos) {
  const child = spawn('npx', ['vite', dir, '--port', port, '--strictPort', '--host', '127.0.0.1'], {
    stdio: 'inherit',
    cwd: root,
  })
  children.push(child)
}

async function ready(url, attempts = 180) {
  for (let i = 0; i < attempts; i++) {
    try {
      const r = await fetch(url)
      if (r.ok) return true
    } catch {
      /* retry */
    }
    await sleep(1000)
  }
  return false
}

if (!(await ready('http://127.0.0.1:4173/'))) {
  console.error('spring-spike4 demo failed to start')
  process.exit(1)
}
await ready('http://127.0.0.1:4174/', 60)
await ready('http://127.0.0.1:4175/', 60)

process.on('SIGINT', () => children.forEach((c) => c.kill()))
process.on('SIGTERM', () => children.forEach((c) => c.kill()))

await new Promise(() => {})