import { describe, expect, it } from 'vitest'
import { defaultPair, gameFigures, reviewMismatch, scoreFor, searchGames } from '@/features/stats/compare'
import type { ReviewedMove, Score } from '@/types'
import { reviewedMove, storedGame, storedReview } from '../helpers'

const cp = (value: number): Score => ({ kind: 'cp', cp: value })
const expected = (value: number) => 1 / (1 + Math.exp(-0.0035 * value))

describe('one game from the owner\'s side', () => {
  const game = storedGame({ id: 'b', userSide: 'b', white: 'Anna', black: 'Me', whiteRating: 1700, blackRating: 1650, result: '0-1' })
  // White: 1. best, 2. blunder. Black: one inaccuracy flagged as a missed chance by method 1, one good move.
  const moves: ReviewedMove[] = [
    reviewedMove({ ply: 1, side: 'w', san: 'f3', score: cp(0), classification: 'best', isTheory: true }),
    reviewedMove({ ply: 2, side: 'b', san: 'e5', score: cp(100), classification: 'inaccuracy', missedOpportunity: true, cpLoss: 100 }),
    reviewedMove({ ply: 3, side: 'w', san: 'g4', score: { kind: 'mate', moves: 1, winner: 'b' }, classification: 'blunder', cpLoss: null }),
    reviewedMove({ ply: 4, side: 'b', san: 'd6', score: cp(0), classification: 'blunder', cpLoss: null }),
  ]
  const figures = gameFigures(game, storedReview({ gameId: 'b', whiteAccuracy: 40, blackAccuracy: 55.5, startScore: cp(20), moves }))!

  it('reads result, rating and accuracy for Black', () => {
    expect(figures).toMatchObject({ side: 'b', result: 'win', opponent: 'Anna', ownRating: 1650, opponentRating: 1700, ratingGap: 50, time: null })
    expect(figures.review).toMatchObject({ accuracy: 55.5, theoryPlies: 1, consistency: null, phases: { opening: null, middlegame: null, endgame: null } })
  })
  it('counts the shown class of the owner\'s moves only', () => {
    expect(figures.review!.classes).toEqual({ missed: 1, blunder: 1 })
  })
  it('turns the largest swing and the curve to the owner\'s side', () => {
    // White allowed mate: from +100 for White to a win for Black.
    expect(figures.review!.swing).toMatchObject({ ply: 3 })
    expect(figures.review!.swing!.change).toBeCloseTo(expected(100))
    const { curve } = figures.review!
    expect(curve.map((point) => point.ply)).toEqual([0, 1, 2, 3, 4])
    expect(curve[0]).toMatchObject({ label: 'Start', score: cp(-20) })
    expect(curve[2]!.expected).toBeCloseTo(1 - expected(100))
    expect(curve[3]).toMatchObject({ expected: 1, score: { kind: 'mate', moves: 1, winner: 'w' } })
  })
  it('averages centipawns only over moves that have them, and not over too few', () => {
    expect(figures.review!.centipawns).toEqual({ value: null, moves: 1 })
    const own = (count: number, cpLoss?: number | null) => Array.from({ length: count }, (_, i) => reviewedMove({ ply: i * 2 + 1, side: 'w', cpLoss: cpLoss === undefined ? undefined : i % 2 ? cpLoss : 0 }))
    const white = storedGame({ id: 'w' })
    const of = (list: ReviewedMove[]) => gameFigures(white, storedReview({ gameId: 'w', moves: list }))!.review!.centipawns
    expect(of(own(8, 50))).toEqual({ value: 25, moves: 8 })
    expect(of([...own(8, 50), reviewedMove({ cpLoss: null }), reviewedMove({ cpLoss: 900, weight: 0 }), reviewedMove({ side: 'b', cpLoss: 900 })])).toEqual({ value: 25, moves: 8 })
    // Reviews of method 1 have no centipawn loss at all.
    expect(of(own(20))).toEqual({ value: null, moves: 0 })
  })
  it('lines up a game that starts later by its move number', () => {
    const fen = 'rnbqkbnr/pppppppp/8/8/8/5N2/PPPPPPPP/RNBQKB1R b KQkq - 1 15'
    const later = gameFigures(storedGame(), storedReview({ moves: [reviewedMove({ ply: 1, side: 'b', san: 'Nf6', fenBefore: fen })] }))!
    expect(later.review!.curve.map((point) => point.ply)).toEqual([29, 30])
  })
  it('works without review, rating, result or side', () => {
    expect(gameFigures(storedGame({ result: '*' }), undefined)).toMatchObject({ result: null, ratingGap: null, review: null, time: null })
    expect(gameFigures(storedGame({ pgn: 'broken [' }), storedReview({ moves: [] }))).toMatchObject({ review: null, time: null })
    expect(gameFigures(storedGame({ userSide: null }), undefined)).toBeNull()
  })
})

describe('scores from one side', () => {
  it('flips for Black without a negative zero', () => {
    expect(scoreFor(cp(0), 'b')).toEqual(cp(0))
    expect(Object.is((scoreFor(cp(0), 'b') as { cp: number }).cp, 0)).toBe(true)
    expect(scoreFor(cp(35), 'w')).toEqual(cp(35))
  })
})

describe('choosing games', () => {
  const list = [
    storedGame({ id: 'old', playedAt: 1, black: 'Ben' }),
    storedGame({ id: 'mid', playedAt: 2, black: 'Cara' }),
    storedGame({ id: 'new', playedAt: 3, black: 'Dana' }),
    storedGame({ id: 'other', playedAt: 9, userSide: null }),
  ]
  it('starts with the latest reviewed games', () => {
    const reviews = new Map([['old', storedReview()], ['mid', storedReview()]])
    expect(defaultPair(list, reviews).map((game) => game.id)).toEqual(['mid', 'old'])
    expect(defaultPair(list, new Map([['old', storedReview()]])).map((game) => game.id)).toEqual(['old', 'new'])
    expect(defaultPair([], new Map())).toEqual([])
  })
  it('finds games by every word', () => {
    const describe = (game: { black: string; speed: string }) => `${game.black} ${game.speed}`
    expect(searchGames(list, 'blitz CAR', describe).map((game) => game.id)).toEqual(['mid'])
    expect(searchGames(list, '  ', describe)).toHaveLength(4)
  })
  it('says when two reviews were made differently', () => {
    expect(reviewMismatch(storedReview(), storedReview())).toBeNull()
    expect(reviewMismatch(storedReview({ depth: 10 }), storedReview({ methodVersion: 2 }))).toMatch(/depth 10 and depth 13, and versions 1 and 2/)
  })
})
