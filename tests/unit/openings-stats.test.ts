import { describe, expect, it } from 'vitest'
import { reviewByGame } from '@/features/stats/aggregate'
import { openingRows, openingVariation, openingVerdict, recentForm, sortOpenings } from '@/features/stats/openings'
import type { GameResult, StoredGame } from '@/types'
import { reviewedMove, storedGame, storedReview } from '../helpers'

const DAY = 86_400_000
const NAJDORF = { eco: 'B90', name: 'Sicilian Defense: Najdorf Variation, English Attack' }
const CLOSED = { eco: 'B23', name: 'Sicilian Defense: Closed' }
const many = (results: GameResult[], change: Partial<StoredGame>, prefix: string) => results.map((result, i) => storedGame({ id: `${prefix}${i}`, result, playedAt: (i + 1) * DAY, ...change }))

describe('opening names', () => {
  it('splits the variation from the family', () => {
    expect(openingVariation(NAJDORF.name)).toBe('Najdorf Variation')
    expect(openingVariation('Scandinavian Defense')).toBe('No named variation')
    expect(openingVariation('Queen\'s Pawn Game, with e6')).toBe('with e6')
  })
})

describe('opening rows', () => {
  const games = [
    storedGame({ id: 'a', opening: NAJDORF, result: '1-0', userSide: 'w', whiteRating: 1500, blackRating: 1600, playedAt: 3 * DAY }),
    storedGame({ id: 'b', opening: CLOSED, result: '1/2-1/2', userSide: 'w', whiteRating: 1500, blackRating: 1480, playedAt: 0 }),
    storedGame({ id: 'c', opening: NAJDORF, result: '*', userSide: 'w', whiteRating: 1500, playedAt: 2 * DAY }),
    storedGame({ id: 'd', opening: NAJDORF, result: '1-0', userSide: 'b', playedAt: 0 }),
    storedGame({ id: 'e', opening: NAJDORF, userSide: null }),
    storedGame({ id: 'f', userSide: 'w' }),
  ]
  const cp = (value: number) => ({ kind: 'cp' as const, cp: value })
  const reviews = reviewByGame([
    storedReview({
      id: 'ra',
      gameId: 'a',
      whiteAccuracy: 90,
      moves: [
        reviewedMove({ ply: 1, side: 'w', isTheory: true, accuracy: 100, score: cp(30) }),
        reviewedMove({ ply: 2, side: 'b', isTheory: true, score: cp(30) }),
        reviewedMove({ ply: 3, side: 'w', accuracy: 80, score: cp(30) }),
        reviewedMove({ ply: 5, side: 'w', accuracy: 60, score: cp(200) }),
      ],
    }),
    storedReview({ id: 'rd', gameId: 'd', blackAccuracy: 70, moves: [reviewedMove({ ply: 1, side: 'w', score: cp(200) })] }),
  ])
  const rows = openingRows(games, reviews)

  it('keeps White and Black apart and leaves out games without a side or a name', () => {
    expect(rows.map((row) => [row.key, row.list.length, row.games])).toEqual([
      ['w|Sicilian Defense', 3, 2],
      ['b|Sicilian Defense', 1, 1],
    ])
    expect(rows[0]!.variations.map((row) => [row.name, row.list.map((game) => game.id)])).toEqual([
      ['Najdorf Variation', ['a', 'c']],
      ['Closed', ['b']],
    ])
  })
  it('gives each mean its own number of games', () => {
    const white = rows[0]!
    expect(white).toMatchObject({ win: 1, draw: 1, loss: 0, score: 0.75, eco: 'B90', lastPlayed: 3 * DAY })
    expect(white.ratingGap).toEqual({ value: 40, games: 2 })
    expect(white.accuracy).toEqual({ value: 90, games: 1 })
    expect(white.openingAccuracy).toEqual({ value: 80, games: 1 })
    expect(white.theory).toEqual({ value: 2, games: 1 })
    expect(white.afterOpening.value).toBeCloseTo(1 / (1 + Math.exp(-0.7)))
  })
  it('reads the evaluation after the opening from Black\'s side for Black', () => {
    const black = rows[1]!
    expect(black).toMatchObject({ loss: 1, score: 0, lastPlayed: null })
    expect(black.afterOpening.value).toBeCloseTo(1 - 1 / (1 + Math.exp(-0.7)))
    expect(black.openingAccuracy).toEqual({ value: null, games: 0 })
  })
  it('has no rows without games', () => {
    expect(openingRows([], new Map())).toEqual([])
  })
  it('sorts with missing values last in both directions', () => {
    expect(sortOpenings(rows, 'last', true, 1).map((row) => row.side)).toEqual(['w', 'b'])
    expect(sortOpenings(rows, 'last', false, 1).map((row) => row.side)).toEqual(['w', 'b'])
    expect(sortOpenings(rows, 'score', false, 1).map((row) => row.side)).toEqual(['b', 'w'])
    // One finished game is below the minimum of two, so its score does not take part.
    expect(sortOpenings(rows, 'score', false, 2).map((row) => row.side)).toEqual(['w', 'b'])
  })
})

describe('recent form', () => {
  it('compares the last five dated games with those before them', () => {
    const games = many(['0-1', '0-1', '1-0', '0-1', '0-1', '1-0', '1-0', '1-0', '1/2-1/2', '0-1'], {}, 'f')
    expect(recentForm(games)).toEqual({ recent: 0.7, earlier: 0.2, change: expect.closeTo(0.5) as number })
    expect(recentForm(games.slice(1))).toBeNull()
    expect(recentForm(games.map((game, i) => (i ? game : { ...game, playedAt: 0 })))).toBeNull()
    expect(recentForm(games.map((game, i) => (i ? game : { ...game, result: '*' as const })))).toBeNull()
  })
})

describe('verdict', () => {
  const good = many(['1-0', '1-0', '1-0', '0-1', '1-0'], { opening: NAJDORF }, 'g')
  const bad = many(['0-1', '0-1', '0-1', '1-0', '0-1'], { opening: { eco: 'C00', name: 'French Defense' } }, 'b')
  it('needs five finished games and a score on the right side of half', () => {
    const out = openingVerdict(openingRows([...good, ...bad], new Map()), 1)
    expect(out.strongest?.name).toBe('Sicilian Defense')
    expect(out.weakest?.name).toBe('French Defense')
    expect(openingVerdict(openingRows([...good.slice(1), ...bad.slice(1)], new Map()), 1)).toEqual({ strongest: null, weakest: null })
    expect(openingVerdict(openingRows(good, new Map()), 1).weakest).toBeNull()
    expect(openingVerdict(openingRows([...good, ...bad], new Map()), 10)).toEqual({ strongest: null, weakest: null })
  })
})
