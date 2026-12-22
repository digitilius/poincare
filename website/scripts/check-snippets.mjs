import { mkdtempSync, writeFileSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { execSync } from 'node:child_process'

const snippetPath = resolve(import.meta.dirname, '../src/lib/quick-start-snippet.ts')
const raw = readFileSync(snippetPath, 'utf8')
const match = raw.match(/export const QUICK_START_SNIPPET = `([\s\S]*?)`\s*as const/)
if (!match) {
  console.error('Could not parse QUICK_START_SNIPPET from quick-start-snippet.ts')
  process.exit(1)
}
const snippet = match[1].trim()

const dir = mkdtempSync(join(tmpdir(), 'poincare-snippet-'))
const tsconfig = {
  compilerOptions: {
    target: 'ES2022',
    module: 'ESNext',
    moduleResolution: 'Bundler',
    strict: true,
    noEmit: true,
    skipLibCheck: true,
    types: [],
    paths: {
      '@digitilius/poincare': [
        resolve(import.meta.dirname, '../node_modules/@digitilius/poincare/dist/poincare.d.ts'),
      ],
      '@digitilius/poincare/style.css': ['./style.css'],
    },
  },
  include: ['snippet.ts', 'css.d.ts'],
}
writeFileSync(join(dir, 'tsconfig.json'), JSON.stringify(tsconfig, null, 2))
writeFileSync(join(dir, 'snippet.ts'), `${snippet}\n`)
writeFileSync(join(dir, 'style.css'), '/* fixture */\n')
writeFileSync(join(dir, 'css.d.ts'), 'declare module "*.css" {}\n')

const tsc = resolve(import.meta.dirname, '../node_modules/typescript/bin/tsc')
try {
  execSync(`node ${JSON.stringify(tsc)} -p tsconfig.json --noEmit`, { cwd: dir, stdio: 'inherit' })
} catch {
  process.exit(1)
}
console.log('check-snippets: OK')