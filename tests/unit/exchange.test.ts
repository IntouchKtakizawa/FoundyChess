import { describe, expect, it } from 'vitest'
import { biggestThreat, exchangeGain } from '@/features/chess/exchange'

describe('static exchange', () => {
  it('wins an undefended piece', () => {
    expect(exchangeGain('4k3/8/8/3n4/8/8/8/3RK3 w - - 0 1', 'd5')).toBe(3)
  })
  it('declines a losing capture', () => {
    expect(exchangeGain('4k3/8/4p3/3n4/8/8/8/3RK3 w - - 0 1', 'd5')).toBe(0)
  })
  it('uses the cheapest attacker first', () => {
    expect(exchangeGain('4k3/8/4p3/3n4/4P3/8/8/3RK3 w - - 0 1', 'd5')).toBe(3)
  })
  it('ignores an attacker that is pinned to its king', () => {
    expect(exchangeGain('4r1k1/8/8/8/3n4/8/4N3/4K3 w - - 0 1', 'd4')).toBe(0)
  })
  it('finds the most valuable loose piece', () => {
    expect(biggestThreat('4k3/8/8/1p1n4/8/8/8/1R1RK3 w - - 0 1')).toEqual({ gain: 3, square: 'd5' })
  })
})
