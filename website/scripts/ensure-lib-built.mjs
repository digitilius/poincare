import { access } from 'node:fs/promises'
import { resolve } from 'node:path'

const libEntry = resolve(import.meta.dirname, '../../dist/poincare.mjs')

try {
  await access(libEntry)
} catch {
  console.error(
    `Missing ${libEntry}. From the repo root run: npm ci && npm run build`,
  )
  process.exit(1)
}