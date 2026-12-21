#!/usr/bin/env node
import { spawn, execSync } from 'node:child_process'
import { setTimeout as sleep } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')

const PORTS = [4173, 4174, 4175, 4176, 4177, 4178, 4179, 4180]

try {
  execSync(`fuser -k ${PORTS.map((p) => `${p}/tcp`).join(' ')} 2>/dev/null || true`, { shell: true })
} catch {
  /* ignore */
}

execSync('npm run build', { stdio: 'inherit', cwd: root })

const demos = [
  ['demos/spring-spike4', '4173'],
  ['demos/hierarchy', '4174'],
  ['demos/concept-graph', '4175'],
  ['demos/style-playground', '4176'],
  ['demos/themes-four', '4177'],
  ['demos/code-explorer', '4178'],
  ['demos/tree-of-life', '4179'],
  ['demos/multi-instance', '4180'],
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

for (const [, port] of demos) {
  if (!(await ready(`http://127.0.0.1:${port}/`, port === '4173' ? 180 : 120))) {
    console.error(`demo on port ${port} failed to start`)
    process.exit(1)
  }
}

process.on('SIGINT', () => children.forEach((c) => c.kill()))
process.on('SIGTERM', () => children.forEach((c) => c.kill()))

await new Promise(() => {})