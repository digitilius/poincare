import { describe, expect, it } from 'vitest'
import { navCurrent } from '../../src/lib/nav-current'

describe('navCurrent', () => {
  it('marks nested docs routes active for slashed /docs/ href', () => {
    expect(navCurrent('/docs/api/', '/docs/')).toBe('page')
    expect(navCurrent('/docs/api', '/docs/')).toBe('page')
    expect(navCurrent('/docs/', '/docs/')).toBe('page')
    expect(navCurrent('/docs/getting-started/', '/docs/')).toBe('page')
  })

  it('does not mark unrelated sections active', () => {
    expect(navCurrent('/gallery/', '/docs/')).toBeUndefined()
    expect(navCurrent('/docs/', '/gallery/')).toBeUndefined()
  })

  it('treats home separately', () => {
    expect(navCurrent('/', '/')).toBe('page')
    expect(navCurrent('/gallery/', '/')).toBeUndefined()
  })
})