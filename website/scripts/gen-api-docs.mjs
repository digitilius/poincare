import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync, mkdirSync, readdirSync } from 'node:fs'
import { resolve, dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'

const websiteRoot = resolve(import.meta.dirname, '..')
const repoRoot = resolve(websiteRoot, '..')
const outPath = resolve(websiteRoot, 'src/generated/api-catalog.json')
const srcIndex = resolve(repoRoot, 'src/index.ts')
const distRoot = resolve(repoRoot, 'dist')

const STYLE_EXPORTS = new Set([
  'PoincareThemeName',
  'PoincareStyleInput',
  'PoincareStyleConfig',
  'SemanticZoomLevel',
  'SemanticZoomMetric',
  'SemanticZoomStyle',
  'NodeStyleFn',
  'EdgeStyleFn',
  'LabelFormatter',
  'NodeStyleContext',
  'EdgeStyleContext',
  'NodeRenderContext',
  'EdgeRenderContext',
  'NodeRenderer',
  'EdgeRenderer',
  'NodeShape',
])

function namesFromExportInner(inner) {
  const names = []
  for (const part of inner.split(',')) {
    const name = part.trim().split(/\s+as\s+/).pop()?.trim()
    if (name) names.push(name)
  }
  return names
}

function parseIndexExports(content) {
  const valueExports = []
  const typeExports = []
  const typeRe = /export type \{([\s\S]*?)\} from/g
  let tm
  while ((tm = typeRe.exec(content))) {
    typeExports.push(...namesFromExportInner(tm[1]))
  }
  const valueRe = /^export \{([^}]+)\} from/gm
  let vm
  while ((vm = valueRe.exec(content))) {
    valueExports.push(...namesFromExportInner(vm[1]))
  }
  return {
    valueExports: [...new Set(valueExports)],
    typeExports: [...new Set(typeExports)],
  }
}

function collectDistDtsFiles(dir, acc = []) {
  for (const name of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, name.name)
    if (name.isDirectory()) {
      if (name.name === 'vendor') continue
      collectDistDtsFiles(p, acc)
    } else if (name.name.endsWith('.d.ts') && !name.name.endsWith('.d.ts.map')) {
      acc.push(p)
    }
  }
  return acc
}

function extractDeclarationSnippet(files, symbolName) {
  for (const file of files) {
    const content = readFileSync(file, 'utf8')
    const source = ts.createSourceFile(file, content, ts.ScriptTarget.Latest, true)
    let found = null
    const visit = (node) => {
      if (found) return
      const isMatch = (n) => {
        const nName = n.name?.getText(source)
        return nName === symbolName
      }
      if (
        (ts.isInterfaceDeclaration(node) ||
          ts.isTypeAliasDeclaration(node) ||
          ts.isClassDeclaration(node) ||
          ts.isFunctionDeclaration(node) ||
          ts.isEnumDeclaration(node)) &&
        isMatch(node)
      ) {
        found = node.getText(source)
        return
      }
      if (ts.isVariableStatement(node)) {
        for (const decl of node.declarationList.declarations) {
          if (decl.name?.getText(source) === symbolName) {
            found = node.getText(source)
            return
          }
        }
      }
      ts.forEachChild(node, visit)
    }
    visit(source)
    if (found) return found
  }
  return null
}

function parseViewerApi(viewerDts) {
  const content = readFileSync(viewerDts, 'utf8')
  const source = ts.createSourceFile(viewerDts, content, ts.ScriptTarget.Latest, true)
  const members = []
  const visit = (node) => {
    if (ts.isClassDeclaration(node) && node.name?.text === 'PoincareViewer') {
      for (const m of node.members) {
        if (m.modifiers?.some((mod) => mod.kind === ts.SyntaxKind.PrivateKeyword)) continue
        if (ts.isConstructorDeclaration(m)) {
          members.push({ kind: 'constructor', signature: m.getText(source).replace(/^constructor/, 'constructor') })
          continue
        }
        if (ts.isMethodDeclaration(m) && m.name) {
          members.push({ kind: 'method', name: m.name.getText(source), signature: m.getText(source) })
        }
        if (ts.isGetAccessorDeclaration(m) && m.name) {
          members.push({ kind: 'property', name: m.name.getText(source), signature: m.getText(source) })
        }
        if (ts.isPropertyDeclaration(m) && m.name && !m.modifiers?.some((mod) => mod.kind === ts.SyntaxKind.PrivateKeyword)) {
          members.push({ kind: 'property', name: m.name.getText(source), signature: m.getText(source) })
        }
      }
    }
    ts.forEachChild(node, visit)
  }
  visit(source)
  return members
}

function parseEventMap(typesDts) {
  const content = readFileSync(typesDts, 'utf8')
  const match = content.match(/export type PoincareEventMap = \{([\s\S]*?)\n\};/)
  if (!match) return []
  const body = match[1]
  const events = []
  const compact = `export type PoincareEventMap = {${body}};`
  const source = ts.createSourceFile('events.ts', compact, ts.ScriptTarget.Latest, true)
  const visit = (node) => {
    if (ts.isTypeAliasDeclaration(node) && node.name.text === 'PoincareEventMap' && node.type?.members) {
      for (const member of node.type.members) {
        if (ts.isPropertySignature(member) && member.name) {
          events.push({
            name: member.name.getText(source),
            type: member.type?.getText(source) ?? 'unknown',
          })
        }
      }
    }
    ts.forEachChild(node, visit)
  }
  visit(source)
  return events
}

function slugId(name) {
  return name.replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase()
}

export function buildCatalog() {
  const indexContent = readFileSync(srcIndex, 'utf8')
  const { valueExports, typeExports } = parseIndexExports(indexContent)
  const dtsFiles = collectDistDtsFiles(distRoot)

  const symbols = []
  for (const name of typeExports) {
    const decl = extractDeclarationSnippet(dtsFiles, name)
    symbols.push({
      id: slugId(name),
      name,
      kind: 'type',
      module: STYLE_EXPORTS.has(name) ? '@digitilius/poincare/style' : '@digitilius/poincare',
      declaration: decl ?? `export type ${name} /* see dist/poincare.d.ts */`,
    })
  }

  for (const name of valueExports) {
    if (name === 'PoincareViewer') continue
    const decl = extractDeclarationSnippet(dtsFiles, name)
    symbols.push({
      id: slugId(name),
      name,
      kind: name === 'DEFAULT_VIEW_OPTIONS' || name === 'sanitizeImageUrl' || name === 'validateGraph' ? 'value' : 'class',
      module: '@digitilius/poincare',
      declaration: decl ?? `export { ${name} }`,
    })
  }

  const viewerMembers = parseViewerApi(resolve(distRoot, 'viewer.d.ts'))
  const events = parseEventMap(resolve(distRoot, 'types.d.ts'))

  return {
    packageVersion: '0.2.0',
    generatedFrom: 'dist/poincare.d.ts',
    valueExports,
    typeExports,
    poincareViewer: {
      id: 'poincare-viewer',
      name: 'PoincareViewer',
      members: viewerMembers,
    },
    events,
    symbols: symbols.sort((a, b) => a.name.localeCompare(b.name)),
  }
}

function stableStringify(obj) {
  return `${JSON.stringify(obj, null, 2)}\n`
}

function digest(content) {
  return createHash('sha256').update(content).digest('hex')
}

const isMain = process.argv[1] === fileURLToPath(import.meta.url)

if (!isMain) {
  // Imported by unit tests — do not write catalog files.
} else {
const isCheck = process.argv.includes('--check')

const catalog = buildCatalog()
const json = stableStringify(catalog)

if (isCheck) {
  let existing
  try {
    existing = readFileSync(outPath, 'utf8')
  } catch {
    console.error('gen-api-docs --check: missing', outPath)
    console.error('Run: node scripts/gen-api-docs.mjs')
    process.exit(1)
  }
  if (digest(existing) !== digest(json)) {
    console.error('gen-api-docs --check: api-catalog.json is out of date with src/index.ts / dist/*.d.ts')
    console.error('Run: node scripts/gen-api-docs.mjs')
    process.exit(1)
  }
  console.log('gen-api-docs --check: OK')
  process.exit(0)
}

mkdirSync(dirname(outPath), { recursive: true })
writeFileSync(outPath, json)
console.log('gen-api-docs: wrote', outPath)
}