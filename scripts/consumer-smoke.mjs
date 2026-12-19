#!/usr/bin/env node
/** npm-pack consumer: import built package from a temp project. */
import { execSync } from 'node:child_process'
import { mkdir, writeFile, rm } from 'node:fs/promises'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const smoke = join(root, '.tmp-consumer-smoke')

await rm(smoke, { recursive: true, force: true })
await mkdir(smoke, { recursive: true })

const tgz = execSync('npm pack --pack-destination /tmp', { cwd: root, encoding: 'utf8' }).trim()
const packed = `/tmp/${tgz}`

await writeFile(
  join(smoke, 'package.json'),
  JSON.stringify(
    {
      name: 'poincare-consumer-smoke',
      type: 'module',
      dependencies: { '@digitilius/poincare': `file:${packed}` },
    },
    null,
    2,
  ),
)

await writeFile(
  join(smoke, 'smoke.mjs'),
  `import { PoincareViewer, buildPersistentSpanningTree } from '@digitilius/poincare'
const g = {
  nodes: [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }],
  edges: [{ id: 'e', source: 'a', target: 'b', directed: true }],
}
const tree = buildPersistentSpanningTree(g, 'a')
if (tree.vertexIds.length !== 2) throw new Error('spanning tree failed')
void PoincareViewer
console.log('consumer-smoke: ok, tree nodes', tree.vertexIds.length)
`,
)

execSync('npm install --no-audit --no-fund', { cwd: smoke, stdio: 'inherit' })
execSync('node smoke.mjs', { cwd: smoke, stdio: 'inherit' })