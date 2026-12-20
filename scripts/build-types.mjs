import { execSync } from 'node:child_process'
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const dist = join(root, 'dist')
await mkdir(dist, { recursive: true })

execSync(
  'npx tsc --project tsconfig.build.json',
  { cwd: root, stdio: 'inherit' },
)

const indexDts = join(dist, 'index.d.ts')
let content = await readFile(indexDts, 'utf8')
content = content.replace(/from '\.\//g, "from './")
await writeFile(join(dist, 'poincare.d.ts'), content)