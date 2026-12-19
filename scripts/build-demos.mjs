#!/usr/bin/env node
import { build } from 'vite'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const root = dirname(fileURLToPath(import.meta.url))
const demos = ['hierarchy', 'concept-graph', 'spring-spike4']

for (const name of demos) {
  const dir = join(root, '..', 'demos', name)
  console.log(`Building demo ${name}…`)
  await build({
    root: dir,
    base: `./`,
    build: {
      outDir: join(dir, 'dist'),
      emptyOutDir: true,
      rollupOptions: { input: join(dir, 'index.html') },
    },
    resolve: {
      alias: {
        '@digitilius/poincare': join(root, '..', 'dist', 'index.js'),
      },
    },
  })
}
console.log('demos built')