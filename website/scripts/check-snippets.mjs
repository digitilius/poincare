import { mkdtempSync, writeFileSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { execSync } from 'node:child_process'

const libDir = resolve(import.meta.dirname, '../src/lib')
const snippetFiles = [
  resolve(libDir, 'quick-start-snippet.ts'),
  resolve(libDir, 'doc-snippets.ts'),
  resolve(libDir, 'playground-snippet.ts'),
]

function collectSnippetsFromFile(path) {
  const raw = readFileSync(path, 'utf8')
  const snippets = []
  const re = /export const (\w+)(?:_SNIPPET)?\s*=\s*`([\s\S]*?)`\s*as const/g
  let m
  while ((m = re.exec(raw))) {
    snippets.push({ name: m[1], code: m[2].trim(), file: path })
  }
  return snippets
}

const all = snippetFiles.flatMap(collectSnippetsFromFile)
if (!all.length) {
  console.error('check-snippets: no snippets found')
  process.exit(1)
}

const dir = mkdtempSync(join(tmpdir(), 'poincare-snippets-'))
const tsconfig = {
  compilerOptions: {
    target: 'ES2022',
    module: 'ESNext',
    moduleResolution: 'Bundler',
    strict: true,
    noEmit: true,
    skipLibCheck: true,
    lib: ['ES2022', 'DOM'],
    types: [],
    paths: {
      '@digitilius/poincare': [
        resolve(import.meta.dirname, '../node_modules/@digitilius/poincare/dist/poincare.d.ts'),
      ],
      '@digitilius/poincare/style.css': ['./style.css'],
    },
  },
  include: ['**/*.ts', 'css.d.ts'],
}
writeFileSync(join(dir, 'tsconfig.json'), JSON.stringify(tsconfig, null, 2))
writeFileSync(join(dir, 'style.css'), '/* fixture */\n')
writeFileSync(join(dir, 'css.d.ts'), 'declare module "*.css" {}\n')

for (const sn of all) {
  const isShell = sn.code.startsWith('#')
  if (isShell) continue
  const needsViewer = /viewer\./.test(sn.code) && !/const viewer/.test(sn.code) && !/new PoincareViewer/.test(sn.code)
  const prefix = needsViewer
    ? `import { PoincareViewer, type PoincareGraphInput } from '@digitilius/poincare'\nconst graph: PoincareGraphInput = { nodes: [{ id: 'n', label: 'N' }], edges: [] }\nconst viewer = new PoincareViewer({ container: document.body, graph })\n`
    : `import '@digitilius/poincare/style.css'\n`
  writeFileSync(join(dir, `${sn.name}.ts`), `${prefix}${sn.code}\n`)
}

const tsc = resolve(import.meta.dirname, '../node_modules/typescript/bin/tsc')
try {
  execSync(`node ${JSON.stringify(tsc)} -p tsconfig.json --noEmit`, { cwd: dir, stdio: 'inherit' })
} catch {
  process.exit(1)
}
console.log(`check-snippets: OK (${all.length} snippets, shell-only skipped)`)