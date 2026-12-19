import { describe, expect, it } from 'vitest'
import { classifyMove, gameAccuracy, moveAccuracy, moveWeight, type MoveFacts } from '@/features/analysis/method'
import { criticalMoments, materialOffered } from '@/features/analysis/review'
import type { ReviewedMove } from '@/types'

const facts = (patch: Partial<MoveFacts>): MoveFacts => ({
  before: 0.55,
  after: 0.55,
  second: 0.54,
  isEngineChoice: false,
  settledDepth: 1,
  offered: 0,
  isRecapture: false,
  mateBefore: null,
  mateKept: false,
  ...patch,
})

describe('move classification', () => {
  it.each([
    [0, 'best'],
    [0.005, 'best'],
    [0.015, 'excellent'],
    [0.04, 'good'],
    [0.08, 'inaccuracy'],
    [0.15, 'mistake'],
    [0.3, 'blunder'],
  ] as const)('a loss of %f is %s', (loss, expected) => {
    expect(classifyMove(facts({ after: 0.55 - loss }))).toBe(expected)
  })

  it('needs every condition for brilliant', () => {
    const brilliant = { isEngineChoice: true, offered: 5, settledDepth: 9, second: 0.5 }
    expect(classifyMove(facts(brilliant))).toBe('brilliant')
    expect(classifyMove(facts({ ...brilliant, offered: 1 }))).toBe('best')
    expect(classifyMove(facts({ ...brilliant, settledDepth: 2 }))).toBe('best')
    expect(classifyMove(facts({ ...brilliant, isRecapture: true }))).toBe('best')
    expect(classifyMove(facts({ ...brilliant, before: 0.4, after: 0.4, second: 0.2 }))).toBe('great')
    expect(classifyMove(facts({ ...brilliant, before: 0.99, after: 0.99, second: 0.97 }))).toBe('best')
  })

  it('an unsound sacrifice is judged by what it loses', () => {
    expect(classifyMove(facts({ offered: 9, settledDepth: 12, after: 0.2 }))).toBe('blunder')
  })

  it('great means the only move that holds, not a forced move', () => {
    expect(classifyMove(facts({ isEngineChoice: true, second: 0.3, settledDepth: 4 }))).toBe('great')
    expect(classifyMove(facts({ isEngineChoice: true, second: 0.3, settledDepth: 1 }))).toBe('best')
    expect(classifyMove(facts({ isEngineChoice: true, second: null }))).toBe('best')
  })

  it('points out a missed short mate in a winning position', () => {
    const missed = { before: 1, after: 0.97, second: 0.97, mateBefore: 2 }
    expect(classifyMove(facts(missed))).toBe('inaccuracy')
    expect(classifyMove(facts({ ...missed, mateKept: true }))).toBe('good')
    expect(classifyMove(facts({ ...missed, mateBefore: 9 }))).toBe('good')
  })
})

describe('accuracy', () => {
  it('is 100 without loss, falls with loss and stays in range', () => {
    expect(moveAccuracy(0)).toBe(100)
    expect(moveAccuracy(0.05)).toBeCloseTo(81.9, 1)
    expect(moveAccuracy(0.1)).toBeGreaterThan(moveAccuracy(0.11))
    expect(moveAccuracy(1)).toBeGreaterThanOrEqual(0)
  })
  it('weights critical choices more than decided positions', () => {
    expect(moveWeight(0.5, 0.3)).toBeGreaterThan(moveWeight(0.5, 0))
    expect(moveWeight(0.5, 0)).toBeGreaterThan(moveWeight(0.99, 0))
  })
  it('has no value without a single free choice', () => {
    expect(gameAccuracy([])).toBeNull()
    expect(gameAccuracy([{ accuracy: 100, weight: 0 }])).toBeNull()
    expect(gameAccuracy([{ accuracy: 100, weight: 1 }, { accuracy: 50, weight: 1 }])).toBe(75)
  })
})

describe('material offered', () => {
  it('counts a piece placed where it can be taken', () => {
    const before = '4k3/8/3p4/8/8/5N2/8/4K3 w - - 0 1'
    expect(materialOffered(before, { san: 'Ne5', uci: 'f3e5', fen: '4k3/8/3p4/4N3/8/8/8/4K3 b - - 1 1' })).toBe(3)
    expect(materialOffered(before, { san: 'Nd4', uci: 'f3d4', fen: '4k3/8/3p4/8/3N4/8/8/4K3 b - - 1 1' })).toBe(0)
  })
  it('does not count a piece that was already lost', () => {
    const before = '4k3/8/3p4/4N3/8/8/7P/4K3 w - - 0 1'
    expect(materialOffered(before, { san: 'h3', uci: 'h2h3', fen: '4k3/8/3p4/4N3/8/7P/8/4K3 b - - 0 1' })).toBe(0)
  })
})

it('lists critical moments in game order, largest first when limited', () => {
  const move = (ply: number, classification: ReviewedMove['classification'], loss: number) => ({ ply, classification, loss, gap: 0 }) as ReviewedMove
  const moves = [move(1, 'best', 0), move(2, 'mistake', 0.15), move(3, 'blunder', 0.5), move(4, 'inaccuracy', 0.09)]
  expect(criticalMoments(moves)).toEqual([2, 3, 4])
  expect(criticalMoments(moves, 1)).toEqual([3])
})
