import { describe, expect, it } from 'vitest'
import { SPEED_LABELS } from '@/features/chess/library'
import { START_FEN } from '@/features/chess/position'
import { accuracyTrend, ALL_GAMES, byOpening, bySpeed, byTheme, importedRatings, mistakesByPhase, openingFamily, ownGames, phaseOf, results, reviewByGame } from '@/features/stats/aggregate'
import { MINIMUM, weaknesses } from '@/features/stats/insights'
import { attempt, reviewedMove, storedGame, storedReview } from '../helpers'

const games = [
  storedGame({ id: 'a', playedAt: 100, result: '1-0', userSide: 'w', whiteRating: 1500, blackRating: 1600 }),
  storedGame({ id: 'b', playedAt: 200, result: '1-0', userSide: 'b', whiteRating: 1510, blackRating: 1490, speed: 'rapid' }),
  storedGame({ id: 'c', playedAt: 300, result: '1/2-1/2', userSide: 'w', whiteRating: 1520, blackRating: 1600 }),
  storedGame({ id: 'd', playedAt: 400, result: '*', userSide: 'w', source: 'local' }),
  storedGame({ id: 'e', playedAt: 500, result: '1-0', userSide: null }),
]

describe('results', () => {
  it('count from the user’s side and ignore unfinished or foreign games', () => {
    const own = ownGames(games)
    expect(own.map((game) => game.id)).toEqual(['a', 'b', 'c', 'd'])
    expect(results(own)).toEqual({ games: 3, win: 1, draw: 1, loss: 1, score: 0.5 })
    expect(results([])).toMatchObject({ games: 0, score: null })
  })

  it('filter by date, time control and source', () => {
    const ids = (change: object) => ownGames(games, { ...ALL_GAMES, ...change }).map((game) => game.id)
    expect(ids({ from: 200 })).toEqual(['b', 'c', 'd'])
    expect(ids({ speed: 'rapid' })).toEqual(['b'])
    expect(ids({ source: 'local' })).toEqual(['d'])
  })
})

describe('accuracy', () => {
  it('uses the user’s side and the deepest review', () => {
    const reviews = reviewByGame([
      storedReview({ id: '1', gameId: 'a', depth: 10, whiteAccuracy: 50 }),
      storedReview({ id: '2', gameId: 'a', depth: 16, whiteAccuracy: 90 }),
      storedReview({ id: '3', gameId: 'b', whiteAccuracy: 10, blackAccuracy: 70 }),
    ])
    expect(accuracyTrend(ownGames(games), reviews).map((point) => [point.accuracy, point.average])).toEqual([[90, 90], [70, 80]])
  })
})

describe('groups', () => {
  it('join variations of one opening but keep colors apart', () => {
    expect(openingFamily('Sicilian Defense: Najdorf Variation, English Attack')).toBe('Sicilian Defense')
    const named = games.slice(0, 3).map((game, index) => ({ ...game, opening: { eco: 'B20', name: index ? 'Sicilian Defense: Alapin' : 'Sicilian Defense' } }))
    expect(byOpening(named, new Map()).map((row) => [row.label, row.games, row.score])).toEqual([['Sicilian Defense (White)', 2, 0.75], ['Sicilian Defense (Black)', 1, 0]])
    expect(bySpeed(ownGames(games), new Map(), SPEED_LABELS).find((row) => row.key === 'rapid')).toMatchObject({ games: 1, loss: 1 })
  })

  it('keep site ratings separate', () => {
    expect(importedRatings(games)).toEqual([
      { source: 'lichess', speed: 'blitz', first: 1500, latest: 1520, latestAt: 300, games: 2 },
      { source: 'lichess', speed: 'rapid', first: 1490, latest: 1490, latestAt: 200, games: 1 },
    ])
  })

  it('split mistakes by phase', () => {
    const ending = '4k3/8/8/8/8/8/4P3/4K2R w K - 0 40'
    expect([phaseOf(START_FEN, 1), phaseOf(START_FEN, 25), phaseOf(ending, 10)]).toEqual(['opening', 'middlegame', 'endgame'])
    const review = storedReview({ gameId: 'a', moves: [reviewedMove(), reviewedMove({ side: 'b', classification: 'blunder' }), reviewedMove({ ply: 79, fenBefore: ending, classification: 'blunder' })] })
    const rows = mistakesByPhase([games[0]!], reviewByGame([review]))
    expect(rows.map((row) => [row.phase, row.moves, row.mistake, row.blunder])).toEqual([['opening', 1, 1, 0], ['middlegame', 0, 0, 0], ['endgame', 1, 0, 1]])
  })

  it('count a hint as unsolved and skip repeated tries', () => {
    const list = [attempt({ themes: ['pin'] }), attempt({ themes: ['pin'], usedHint: true }), attempt({ themes: ['pin'], rated: false })]
    expect(byTheme(list)).toEqual([{ id: 'pin', label: 'Pins', attempts: 2, solved: 1, rate: 0.5 }])
  })
})

describe('weaknesses', () => {
  const failing = Array.from({ length: 10 }, () => attempt({ themes: ['skewer'], solved: false }))
  const solving = (count: number) => Array.from({ length: count }, () => attempt({ themes: ['fork'] }))

  it('say nothing without enough data', () => {
    expect(weaknesses([], [], [])).toEqual([])
    expect(weaknesses([], [], [...failing, ...solving(MINIMUM.totalAttempts - failing.length - 1)])).toEqual([])
  })

  it('name a theme that is clearly behind, with its numbers', () => {
    const [found] = weaknesses([], [], [...failing, ...solving(20)])
    expect(found).toMatchObject({ id: 'theme-skewer', action: { to: '/puzzles?theme=skewer' } })
    expect(found!.detail).toContain('0 of 10')
  })

  it('name the weakest phase only with enough reviewed games', () => {
    const ending = '4k3/8/8/8/8/8/4P3/4K2R w K - 0 40'
    const moves = Array.from({ length: 40 }, (_, index) => (index < 20 ? reviewedMove({ classification: 'best' }) : reviewedMove({ ply: 81, fenBefore: ending, classification: index < 24 ? 'blunder' : 'best' })))
    const make = (count: number) => {
      const own = Array.from({ length: count }, (_, index) => storedGame({ id: `w${index}` }))
      return weaknesses(own, own.map((game) => storedReview({ id: game.id, gameId: game.id, moves })), [])
    }
    expect(make(MINIMUM.reviewedGames - 1)).toEqual([])
    expect(make(MINIMUM.reviewedGames)[0]).toMatchObject({ id: 'phase-endgame' })
  })

  it('name an opening that scores badly', () => {
    const lost = Array.from({ length: 6 }, (_, index) => storedGame({ id: `l${index}`, result: '0-1', opening: { eco: 'C20', name: "King's Pawn Game" } }))
    expect(weaknesses(lost, [], []).map((item) => item.id)).toEqual(["opening-w|King's Pawn Game"])
    expect(weaknesses(lost.slice(1), [], [])).toEqual([])
  })
})
