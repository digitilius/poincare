#!/usr/bin/env node
import { execSync } from 'node:child_process'
import { mkdir, writeFile, rm } from 'node:fs/promises'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const outDir = join('/tmp', `poincare-consumer-${Date.now()}`)

await rm(outDir, { recursive: true, force: true })
await mkdir(outDir, { recursive: true })

const tgzName = execSync('npm pack --pack-destination /tmp', { cwd: root, encoding: 'utf8' }).trim()
const packed = join('/tmp', tgzName)

await writeFile(
  join(outDir, 'package.json'),
  JSON.stringify(
    {
      name: 'poincare-consumer-smoke',
      type: 'module',
      devDependencies: {
        '@digitilius/poincare': `file:${packed}`,
        typescript: '^5.7.2',
        vite: '^6.0.6',
        '@playwright/test': '^1.49.1',
      },
    },
    null,
    2,
  ),
)

await writeFile(
  join(outDir, 'tsconfig.json'),
  JSON.stringify({
    compilerOptions: {
      module: 'ESNext',
      moduleResolution: 'bundler',
      lib: ['ES2022', 'DOM'],
      strict: true,
      noEmit: true,
    },
    include: ['src'],
  }),
)

await mkdir(join(outDir, 'src'), { recursive: true })
await writeFile(
  join(outDir, 'src', 'app.ts'),
  `import { PoincareViewer } from '@digitilius/poincare'
import '@digitilius/poincare/style.css'
export function mount(el: HTMLElement) {
  return new PoincareViewer({
    container: el,
    graph: {
      nodes: [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }],
      edges: [{ id: 'e', source: 'a', target: 'b', directed: true, relation: 'link' }],
    },
    initialFocus: 'a',
    width: 400,
    height: 400,
  })
}
`,
)

await writeFile(
  join(outDir, 'index.html'),
  `<!DOCTYPE html><html><head><link rel="icon" href="data:,"></head><body><div id="root"></div><script type="module">
import { mount } from './src/app.ts'
void (async () => {
  const v = mount(document.getElementById('root'))
  await v.ready
  await v.focus('b')
  document.body.dataset.ok = '1'
})()
</script></body></html>`,
)

await writeFile(
  join(outDir, 'vite.config.ts'),
  `import { defineConfig } from 'vite'
export default defineConfig({ root: '.', build: { target: 'es2022' } })
`,
)

execSync('npm install --no-audit --no-fund', { cwd: outDir, stdio: 'inherit' })
execSync('npx tsc -p tsconfig.json', { cwd: outDir, stdio: 'inherit' })
execSync('npx vite build', { cwd: outDir, stdio: 'inherit' })

console.log('pack-consumer-smoke: ok at', outDir)