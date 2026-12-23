import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { buildCatalog } from '../../scripts/gen-api-docs.mjs'

const catalogPath = resolve(import.meta.dirname, '../../src/generated/api-catalog.json')

describe('API catalog', () => {
  it('matches gen-api-docs output (no drift)', () => {
    const fresh = buildCatalog()
    const committed = JSON.parse(readFileSync(catalogPath, 'utf8'))
    expect(fresh).toEqual(committed)
  })

  it('includes core viewer exports', () => {
    const catalog = JSON.parse(readFileSync(catalogPath, 'utf8'))
    expect(catalog.valueExports).toContain('PoincareViewer')
    expect(catalog.typeExports).toContain('PoincareGraphInput')
    expect(catalog.poincareViewer.members.some((m: { name: string }) => m.name === 'focus')).toBe(true)
  })
})