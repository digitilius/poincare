import { execSync } from 'node:child_process'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

describe('website public API boundary', () => {
  it('rejects hypertree references under src/', () => {
    const script = resolve(import.meta.dirname, '../../scripts/check-no-hypertree.mjs')
    expect(() => execSync(`node ${JSON.stringify(script)}`, { stdio: 'pipe' })).not.toThrow()
  })
})