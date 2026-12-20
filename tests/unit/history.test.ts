import { describe, expect, it } from 'vitest'
import { FocusHistory } from '../../src/history.js'

describe('FocusHistory', () => {
  it('truncates forward stack on new focus after back', () => {
    const h = new FocusHistory('a')
    h.push('b')
    h.push('c')
    h.backStep()
    h.push('d')
    expect(h.canForward()).toBe(false)
    expect(h.getCurrent()).toBe('d')
  })

  it('supports forward()', () => {
    const h = new FocusHistory('a')
    h.push('b')
    h.backStep()
    expect(h.forwardStep()).toBe('b')
  })
})