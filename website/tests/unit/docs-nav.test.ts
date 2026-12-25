import { describe, expect, it } from 'vitest'
import { DOCS_SIDEBAR, docsNavActive } from '../../src/lib/docs-nav'

describe('docs navigation', () => {
  it('lists all documentation routes', () => {
    const hrefs = DOCS_SIDEBAR.map((i) => i.href)
    expect(hrefs).toEqual([
      '/docs/',
      '/docs/getting-started/',
      '/docs/concepts/',
      '/docs/api/',
      '/docs/examples/',
      '/licensing/',
    ])
  })

  it('highlights the current sidebar page only', () => {
    expect(docsNavActive('/docs/api/', '/docs/')).toBe(false)
    expect(docsNavActive('/docs/api/', '/docs/api/')).toBe(true)
    expect(docsNavActive('/docs/', '/docs/')).toBe(true)
    expect(docsNavActive('/licensing/', '/licensing/')).toBe(true)
    expect(docsNavActive('/licensing', '/licensing/')).toBe(true)
  })
})