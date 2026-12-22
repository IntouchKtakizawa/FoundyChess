import { describe, expect, it } from 'vitest'
import { keyMistake, ratingPools, recentForm } from '@/components/home/form'
import { ownGames, reviewByGame } from '@/features/stats/aggregate'
import { ratingHistories } from '@/features/stats/reports'
import type { StoredGame } from '@/types'
import { reviewedMove, storedGame, storedReview } from '../helpers'

const DAY = 86_400_000
const NOW = 1000 * DAY
const played = (id: string, daysAgo: number, change: Partial<StoredGame> = {}) => storedGame({ id, playedAt: NOW - daysAgo * DAY, ...change })
const some = (count: number, prefix: string, daysAgo: number, change?: (index: number) => Partial<StoredGame>) => Array.from({ length: count }, (_, index) => played(`${prefix}${index}`, daysAgo, change?.(index)))

describe('form over a period', () => {
  it('compares score and accuracy with the period before', () => {
    // Now: 8 wins and 2 losses, 80%. Before: 2 wins and 8 losses, 20%.
    const games = [...some(10, 'n', 3, (index) => ({ result: index > 1 ? '1-0' : '0-1' })), ...some(10, 'b', 40, (index) => ({ result: index < 2 ? '1-0' : '0-1' })), played('old', 400)]
    const reviews = reviewByGame(games.map((game) => storedReview({ id: game.id, gameId: game.id, whiteAccuracy: game.id.startsWith('n') ? 90 : 84.5 })))
    const form = recentForm(ownGames(games), reviews, 30, NOW)
    expect(form.now.results).toMatchObject({ games: 10, score: 0.8 })
    expect(form.before.results).toMatchObject({ games: 10, score: 0.2 })
    expect(form.scoreChange).toEqual({ change: expect.closeTo(0.6), verdict: 'better' })
    expect(form.accuracyChange).toEqual({ change: expect.closeTo(5.5), verdict: 'better' })
    expect(form.all.results.games).toBe(21)
  })

  it('shows no change below the minimum, and ignores unfinished games in the score', () => {
    const games = [...some(5, 'n', 3), ...some(4, 'b', 40), played('open', 40, { result: '*' })]
    const form = recentForm(games, new Map(), 30, NOW)
    expect(form.before.results.games).toBe(4)
    expect(form.scoreChange.verdict).toBe('few')
    expect(form.now.accuracy).toEqual({ value: null, games: 0 })
  })

  it('calls a small difference chance, as Reports does', () => {
    const games = [...some(10, 'n', 3, (index) => ({ result: index < 6 ? '1-0' : '0-1' })), ...some(10, 'b', 40, (index) => ({ result: index < 4 ? '1-0' : '0-1' }))]
    expect(recentForm(games, new Map(), 30, NOW).scoreChange).toEqual({ change: expect.closeTo(0.2), verdict: 'chance' })
  })

  it('counts undated games only under all games', () => {
    const form = recentForm([played('a', 1), storedGame({ id: 'b', playedAt: 0 })], new Map(), 30, NOW)
    expect([form.now.results.games, form.before.results.games, form.all.results.games, form.undated]).toEqual([1, 0, 2, 1])
    expect(recentForm([], new Map(), 30, NOW).all.results.score).toBeNull()
  })
})

describe('rating pools', () => {
  it('measures the change from the last game before the period, one pool at a time', () => {
    const games = [
      played('a', 50, { whiteRating: 1500 }),
      played('b', 35, { whiteRating: 1520 }),
      played('c', 2, { whiteRating: 1490 }),
      played('d', 1, { source: 'chesscom', whiteRating: 1200 }),
      played('e', 60, { speed: 'rapid', whiteRating: 1700 }),
    ]
    expect(ratingPools(ratingHistories(games), 30, NOW)).toEqual([
      { source: 'lichess', speed: 'blitz', rating: 1490, games: 3, recent: 1, change: -30 },
      { source: 'lichess', speed: 'rapid', rating: 1700, games: 1, recent: 0, change: null },
      { source: 'chesscom', speed: 'blitz', rating: 1200, games: 1, recent: 1, change: null },
    ])
  })
})

describe('key mistake', () => {
  it('is the costliest error of the user', () => {
    const moves = [reviewedMove({ loss: 0.12 }), reviewedMove({ ply: 2, side: 'b', loss: 0.9, classification: 'blunder' }), reviewedMove({ ply: 3, loss: 0.3, classification: 'blunder' }), reviewedMove({ ply: 5, loss: 0.4, classification: 'good' })]
    expect(keyMistake(storedGame(), storedReview({ moves }))).toMatchObject({ kind: 'blunder', move: { ply: 3 } })
    expect(keyMistake(storedGame({ userSide: null }), storedReview({ moves }))).toBeNull()
    expect(keyMistake(storedGame(), undefined)).toBeNull()
  })
})
