import { describe, expect, it } from 'vitest'
import { TECHNOLOGY_SIDEBAR, technologyNavActive } from '../../src/lib/technology-nav'

describe('technology-nav', () => {
  it('lists mathematics articles and engineering pages', () => {
    const hrefs = TECHNOLOGY_SIDEBAR.filter((e) => 'href' in e).map((e) => e.href)
    expect(hrefs).toContain('/technology/mathematics/mobius-transformations/')
    expect(hrefs).toContain('/technology/algorithms/')
  })

  it('highlights exact mathematics index separately from overview', () => {
    expect(technologyNavActive('/technology/', '/technology/')).toBe(true)
    expect(technologyNavActive('/technology/mathematics/', '/technology/')).toBe(false)
    expect(technologyNavActive('/technology/mathematics/', '/technology/mathematics/')).toBe(true)
    expect(technologyNavActive('/technology/mathematics/foo/', '/technology/mathematics/foo/')).toBe(true)
  })
})