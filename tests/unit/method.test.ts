import { describe, expect, it } from 'vitest'
import { ANALYSIS_CONFIG } from '@/features/analysis/config'
import { centipawnLoss, classifyMove, gameAccuracy, moveAccuracy, moveWeight, needsOpponentLoss, type MoveFacts } from '@/features/analysis/method'
import { materialOffered } from '@/features/analysis/judge'
import { criticalMoments } from '@/features/analysis/review'
import { playMove } from '@/features/chess/position'
import type { ReviewedMove } from '@/types'

const facts = (patch: Partial<MoveFacts>): MoveFacts => ({
  before: 0.55,
  after: 0.55,
  second: 0.54,
  isEngineChoice: false,
  settledDepth: 1,
  doubt: 0,
  legalMoves: 30,
  offered: 0,
  easyGain: 0,
  isRecapture: false,
  isTheory: false,
  mateBefore: null,
  mateAfter: null,
  opponentLoss: null,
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

  it('refuses special praise for what was not needed or what the next search doubts', () => {
    const brilliant = { isEngineChoice: true, offered: 5, settledDepth: 9, second: 0.5 }
    // Another move was just as good, or won easily.
    expect(classifyMove(facts({ ...brilliant, second: 0.54 }))).toBe('best')
    expect(classifyMove(facts({ ...brilliant, before: 0.96, after: 0.96, second: 0.91 }))).toBe('best')
    expect(classifyMove(facts({ ...brilliant, doubt: 0.15 }))).toBe('best')
    expect(classifyMove(facts({ isEngineChoice: true, second: 0.3, settledDepth: 4, doubt: 0.15 }))).toBe('best')
  })

  it('an unsound sacrifice is judged by what it loses', () => {
    expect(classifyMove(facts({ offered: 9, settledDepth: 12, after: 0.2 }))).toBe('blunder')
  })

  it('great means the only move that holds, not a forced move', () => {
    expect(classifyMove(facts({ isEngineChoice: true, second: 0.3, settledDepth: 4 }))).toBe('great')
    expect(classifyMove(facts({ isEngineChoice: true, second: 0.3, settledDepth: 1 }))).toBe('best')
    expect(classifyMove(facts({ isEngineChoice: true, second: null }))).toBe('best')
  })

  it('never calls an obvious or forced choice great', () => {
    const great = { isEngineChoice: true, second: 0.3, settledDepth: 4 }
    expect(classifyMove(facts({ ...great, easyGain: 9 }))).toBe('best')
    expect(classifyMove(facts({ ...great, legalMoves: 2 }))).toBe('best')
    expect(classifyMove(facts({ ...great, isRecapture: true }))).toBe('best')
  })

  it('calls theory book only while the engine does not refute it', () => {
    expect(classifyMove(facts({ isTheory: true, isEngineChoice: true, second: 0.3, settledDepth: 9 }))).toBe('book')
    expect(classifyMove(facts({ isTheory: true, after: 0.46 }))).toBe('book')
    expect(classifyMove(facts({ isTheory: true, after: 0.3 }))).toBe('blunder')
    expect(classifyMove(facts({ isTheory: true, before: 1, after: 0.95, mateBefore: 1 }))).toBe('missed')
  })

  it('tells a missed chance from an ordinary error', () => {
    const chance = { before: 0.8, after: 0.6, opponentLoss: 0.3 }
    expect(classifyMove(facts(chance))).toBe('missed')
    expect(classifyMove(facts({ ...chance, opponentLoss: 0.02 }))).toBe('mistake')
    expect(classifyMove(facts({ ...chance, after: 0.2 }))).toBe('blunder')
    expect(needsOpponentLoss(facts({ ...chance, opponentLoss: null }))).toBe(true)
    expect(needsOpponentLoss(facts({ opponentLoss: null }))).toBe(false)
  })

  it('compares mates by who mates and how fast', () => {
    const mate = { before: 1, after: 1, second: 1 }
    expect(classifyMove(facts({ ...mate, mateBefore: 1, mateAfter: 0 }))).toBe('best')
    expect(classifyMove(facts({ ...mate, mateBefore: 3, mateAfter: 2 }))).toBe('best')
    expect(classifyMove(facts({ ...mate, mateBefore: 1, mateAfter: 2 }))).toBe('excellent')
    expect(classifyMove(facts({ ...mate, mateBefore: 1, mateAfter: 8 }))).toBe('good')
    expect(classifyMove(facts({ ...mate, after: 0.97, mateBefore: 2 }))).toBe('missed')
    expect(classifyMove(facts({ ...mate, after: 0.97, mateBefore: 9 }))).toBe('good')
    expect(classifyMove(facts({ ...mate, after: 0, mateBefore: 2, mateAfter: -3 }))).toBe('blunder')
    expect(classifyMove(facts({ before: 0.03, after: 0, mateAfter: -2 }))).toBe('inaccuracy')
    expect(classifyMove(facts({ before: 0.6, after: 0, mateAfter: -1 }))).toBe('blunder')
    expect(classifyMove(facts({ before: 0, after: 0, mateBefore: -4, mateAfter: -4 }))).toBe('best')
    expect(classifyMove(facts({ before: 0, after: 0, mateBefore: -4, mateAfter: -1 }))).toBe('good')
  })

  it('takes every threshold from the config', () => {
    const strict = { ...ANALYSIS_CONFIG, loss: { ...ANALYSIS_CONFIG.loss, good: 0.03 } }
    expect(classifyMove(facts({ after: 0.51 }))).toBe('good')
    expect(classifyMove(facts({ after: 0.51 }), strict)).toBe('inaccuracy')
  })

  it('has no centipawn loss when a mate is involved', () => {
    const cp = (value: number) => ({ kind: 'cp' as const, cp: value })
    expect(centipawnLoss(cp(50), cp(-100), 'w', false)).toBe(150)
    expect(centipawnLoss(cp(50), cp(-100), 'b', false)).toBe(0)
    expect(centipawnLoss(cp(-50), cp(100), 'b', false)).toBe(150)
    expect(centipawnLoss(cp(50), { kind: 'mate', moves: 2, winner: 'b' }, 'w', false)).toBeNull()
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
  it('counts an attacked piece that is left standing, but not one that cannot be saved', () => {
    const free = '4k3/8/3p4/4N3/8/8/7P/4K3 w - - 0 1'
    expect(materialOffered(free, { san: 'h3', uci: 'h2h3', fen: '4k3/8/3p4/4N3/8/7P/8/4K3 b - - 0 1' })).toBe(3)
    // The knight in the corner has no safe square.
    const trapped = '4k3/8/8/8/8/1p3b2/8/N3K3 w - - 0 1'
    const move = playMove('r3k3/8/1p6/8/8/8/7P/N3K2R w - - 0 1', 'h3')!
    expect(materialOffered('r3k3/8/1p6/8/8/8/7P/N3K2R w - - 0 1', move)).toBe(3)
    expect(materialOffered(trapped, playMove(trapped, 'Kf2')!)).toBe(0)
  })
})

describe('what counts as an offer', () => {
  const offered = (fen: string, san: string) => materialOffered(fen, playMove(fen, san)!)

  it('a new queen that is taken costs a pawn, not a queen', () => {
    // Lichess puzzle 3hU1V: Black promotes with check so that the king has to take.
    expect(offered('R5nq/p1p5/2p5/k6p/8/1QPB3b/PP3PpK/R1B5 b - - 0 25', 'g1=Q+')).toBeLessThan(2)
    expect(offered('5r1k/4P1pp/8/8/8/8/6PP/4R1K1 w - - 0 1', 'e8=Q')).toBe(0)
  })

  it('a queen left hanging while the pawn takes a rook and promotes is a trade', () => {
    // Lichess puzzle 2cTkJ: 1... g2+ 2. Rxf3 gxf1=Q+.
    expect(offered('8/6k1/1p4p1/3P4/1P6/P3RqpK/5P2/5R2 b - - 1 36', 'g2+')).toBe(0)
  })

  it('a rook given to get a pawn through is a sacrifice', () => {
    // Lichess puzzle 15dNJ: 1. Rf2 Rxf2 2. e8=Q.
    expect(offered('8/4PR2/6p1/8/6KP/3p4/3kr3/8 w - - 0 45', 'Rf2')).toBe(5)
  })

  it('ignoring an attacked knight is an offer, but not when the opponent\'s queen hangs in return', () => {
    expect(offered('q3k3/8/1N1p4/4N3/8/8/6P1/4K3 w - - 0 1', 'g3')).toBe(0)
    expect(offered('q3k3/8/3p4/4N3/8/8/6P1/4K3 w - - 0 1', 'g3')).toBe(3)
  })

  it('counts the pawn won en passant', () => {
    // exd6 e.p. is recaptured: pawn for pawn.
    expect(offered('4k3/2p5/8/3pP3/8/8/8/4K3 w - d6 0 2', 'exd6')).toBe(0)
  })
})

it('lists critical moments in game order, largest first when limited', () => {
  const move = (ply: number, classification: ReviewedMove['classification'], loss: number) => ({ ply, classification, loss, gap: 0 }) as ReviewedMove
  const moves = [move(1, 'best', 0), move(2, 'mistake', 0.15), move(3, 'blunder', 0.5), move(4, 'inaccuracy', 0.09)]
  expect(criticalMoments(moves)).toEqual([2, 3, 4])
  expect(criticalMoments(moves, 1)).toEqual([3])
})
