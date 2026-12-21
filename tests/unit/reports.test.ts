import { describe, expect, it } from 'vitest'
import { reviewByGame } from '@/features/stats/aggregate'
import { activity, bySide, conversion, ratingSeries, timeUse } from '@/features/stats/reports'
import { reviewedMove, storedGame, storedReview } from '../helpers'

const games = [
  storedGame({ id: 'a', playedAt: 100, result: '1-0', userSide: 'w', whiteRating: 1500, blackRating: 1600, speed: 'blitz' }),
  storedGame({ id: 'b', playedAt: 200, result: '0-1', userSide: 'w', whiteRating: 1490, blackRating: 1500, speed: 'blitz' }),
  storedGame({ id: 'c', playedAt: 300, result: '1-0', userSide: 'b', whiteRating: 1510, blackRating: 1000, speed: 'rapid' }),
]

describe('ratingSeries', () => {
  it('follows one time control, the busiest when none is chosen', () => {
    const all = ratingSeries(games, 'all')
    expect(all.speed).toBe('blitz')
    expect(all.points.map((point) => point.rating)).toEqual([1500, 1490])
    expect(ratingSeries(games, 'rapid').points.map((point) => point.rating)).toEqual([1000])
  })
  it('is empty without ratings', () => {
    expect(ratingSeries([storedGame({ userSide: null })], 'all')).toEqual({ speed: null, points: [] })
  })
})

describe('bySide', () => {
  it('splits results by the colour the user played', () => {
    const [white, black] = bySide(games, new Map())
    expect(white).toMatchObject({ games: 2, win: 1, loss: 1 })
    expect(black).toMatchObject({ games: 1, loss: 1 })
    expect(white!.accuracy).toBeNull()
  })
})

describe('activity', () => {
  it('lays out whole weeks and counts games per day', () => {
    const now = new Date(2026, 11, 21, 15).getTime()
    const weeks = activity([storedGame({ playedAt: new Date(2026, 11, 20, 9).getTime() }), storedGame({ id: 'x', playedAt: new Date(2026, 11, 20, 18).getTime() })], 4, now)
    expect(weeks).toHaveLength(4)
    expect(weeks.every((week) => week.length === 7)).toBe(true)
    expect(weeks.flat().find((day) => day.key === '2026-12-20')?.games).toBe(2)
    expect(weeks.flat().reduce((sum, day) => sum + day.games, 0)).toBe(2)
  })
})

describe('conversion', () => {
  const moves = (cp: number) => Array.from({ length: 30 }, (_, index) => reviewedMove({ ply: index + 1, score: { kind: 'cp', cp } }))
  it('counts games where the user stood clearly better, and how they ended', () => {
    const list = [storedGame({ id: 'w', result: '1-0' }), storedGame({ id: 'd', result: '1/2-1/2' }), storedGame({ id: 'z', result: '0-1' })]
    const map = reviewByGame([
      storedReview({ id: 'r1', gameId: 'w', moves: moves(900) }),
      storedReview({ id: 'r2', gameId: 'd', moves: moves(900) }),
      storedReview({ id: 'r3', gameId: 'z', moves: moves(-900) }),
    ])
    expect(conversion(list, map)).toEqual({ winning: { games: 2, won: 1, drawn: 1, lost: 0 }, losing: { games: 1, saved: 0 }, reviewed: 3 })
  })
  it('ignores games without a review', () => {
    expect(conversion([storedGame()], new Map()).reviewed).toBe(0)
  })
})

describe('timeUse', () => {
  it('reads spent time from clock comments and reports missing clocks honestly', () => {
    const clocks = storedGame({ id: 'c', timeControl: '60+0', userSide: 'w', result: '1-0', pgn: '1. e4 {[%clk 0:00:58]} e5 {[%clk 0:00:55]} 2. Nf3 {[%clk 0:00:50]} Nc6 {[%clk 0:00:52]} 1-0' })
    const bare = storedGame({ id: 'n', timeControl: '60+0', pgn: '1. e4 e5 1-0' })
    const out = timeUse([clocks, bare])
    expect(out.withClocks).toBe(1)
    expect(out.total).toBe(2)
    expect(out.perMove[0]).toMatchObject({ moves: 2, seconds: 5 })
    expect(out.perMove[2]!.moves).toBe(0)
  })
})
