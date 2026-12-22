import { describe, expect, it } from 'vitest'
import { accuracyTrend, ownGames, ratedOf, ratingGap, reviewByGame, strengthOf } from '@/features/stats/aggregate'
import { accuracyBins, accuracySpread, bestAndWorst, blunderFree, errorsOverTime, gameAccuracies } from '@/features/stats/consistency'
import { isFiltered, NO_FILTER, previousPeriod, readFilter, tabSearch, toStatsFilter, writeFilter } from '@/features/stats/filters'
import { deviation, mean, quantile } from '@/features/stats/numbers'
import { bandOf, byStrength, eloExpected, frequentOpponents, opponentPools, surprises } from '@/features/stats/opponents'
import { chanceLimit, compareMeasures, periodStats, ratingSummary, type Measure } from '@/features/stats/progress'
import { niceTicks, timeTicks } from '@/components/reports/scale'
import type { MoveClass, StoredGame } from '@/types'
import { reviewedMove, storedGame, storedReview } from '../helpers'

const DAY = 86_400_000
const on = (month: number, day: number, hour = 12) => new Date(2026, month - 1, day, hour).getTime()
const rated = (id: string, own: number, opponent: number, change: Partial<StoredGame> = {}) => storedGame({ id, whiteRating: own, blackRating: opponent, ...change })
/** A review with the given classes for White's moves. */
const review = (gameId: string, accuracy: number, classes: MoveClass[] = ['best']) =>
  storedReview({ id: `r-${gameId}`, gameId, whiteAccuracy: accuracy, moves: classes.map((classification, index) => reviewedMove({ ply: index * 2 + 1, classification })) })

describe('report filters', () => {
  it('survives a round trip through the address and keeps other parameters', () => {
    const filter = { period: 'custom', from: '2026-03-01', to: '2026-03-31', speed: 'blitz', source: 'lichess', side: 'b', rated: true, strength: 'higher' } as const
    const params = writeFilter(new URLSearchParams('tab=progress&a=1'), filter)
    expect(params.get('tab')).toBe('progress')
    expect(params.get('a')).toBe('1')
    expect(readFilter(params)).toEqual(filter)
    expect(writeFilter(params, NO_FILTER).toString()).toBe('tab=progress&a=1')
    expect(tabSearch(params, 'overview')).not.toContain('tab=')
    expect(tabSearch(new URLSearchParams(), 'overview')).toBe('')
  })
  it('ignores values it does not know', () => {
    expect(readFilter(new URLSearchParams('period=7&speed=hyper&source=constructor&side=x&rated=yes&strength=1'))).toEqual(NO_FILTER)
    expect(readFilter(new URLSearchParams('period=custom&from=2026-02-31&to=soon'))).toEqual({ ...NO_FILTER, period: 'custom' })
    expect(isFiltered(NO_FILTER)).toBe(false)
  })
  it('leaves undated games out of any period, also one with an end only', () => {
    const games = [storedGame({ id: 'undated', playedAt: 0 }), storedGame({ id: 'old', playedAt: -5 * DAY }), storedGame({ id: 'late', playedAt: on(6, 1) })]
    const ids = (from: string, to: string) => ownGames(games, toStatsFilter({ ...NO_FILTER, period: 'custom', from, to })).map((game) => game.id)
    expect(ids('', '')).toHaveLength(3)
    expect(ids('', '2026-05-31')).toEqual(['old'])
    expect(ids('2026-06-01', '2026-06-01')).toEqual(['late'])
  })
  it('filters by colour, opponent strength and rated games', () => {
    const games = [
      rated('up', 1500, 1600, { pgn: '[Event "Rated Blitz game"]\n\n1. e4 *' }),
      rated('level', 1500, 1599, { pgn: '[Event "casual blitz game"]\n\n1. e4 *' }),
      rated('down', 1500, 1400, { userSide: 'b' }),
      storedGame({ id: 'none' }),
      storedGame({ id: 'nobody', userSide: null, whiteRating: 1, blackRating: 500 }),
    ]
    const ids = (change: object) => ownGames(games, { from: null, speed: 'all', source: 'all', ...change }).map((game) => game.id)
    expect(ids({ strength: 'higher' })).toEqual(['up', 'down'])
    expect(ids({ strength: 'similar' })).toEqual(['level'])
    expect(ids({ side: 'b' })).toEqual(['down'])
    expect(ids({ rated: true })).toEqual(['up'])
    expect(games.map(ratedOf)).toEqual([true, false, null, null, null])
    expect(ratedOf(storedGame({ source: 'computer' }))).toBe(false)
    expect(ratedOf(storedGame({ source: 'chesscom', rated: true }))).toBe(true)
    expect(ratedOf(storedGame({ source: 'pgn', pgn: 'not a [Event game' }))).toBeNull()
  })
})

describe('the period before', () => {
  it('has equal length and shares no moment with the chosen one', () => {
    const now = on(12, 22)
    const span = previousPeriod({ ...NO_FILTER, period: 30 }, now)!
    const { from } = toStatsFilter({ ...NO_FILTER, period: 30 }, now)
    expect(span.to).toBe(from! - 1)
    expect(from! - span.from).toBe(30 * DAY)
    const edge = [storedGame({ playedAt: from! })]
    expect(ownGames(edge, { ...toStatsFilter(NO_FILTER), from })).toHaveLength(1)
    expect(ownGames(edge, { ...toStatsFilter(NO_FILTER), ...span })).toHaveLength(0)
  })
  it('counts calendar days for a custom range', () => {
    const span = previousPeriod({ ...NO_FILTER, period: 'custom', from: '2026-04-01', to: '2026-04-30' })!
    expect(new Date(span.from).toDateString()).toBe(new Date(2026, 2, 2).toDateString())
    expect(span.to).toBe(new Date(2026, 3, 1).getTime() - 1)
  })
  it('does not exist without a start or for a backwards range', () => {
    expect(previousPeriod(NO_FILTER)).toBeNull()
    expect(previousPeriod({ ...NO_FILTER, period: 'custom', to: '2026-04-30' })).toBeNull()
    expect(previousPeriod({ ...NO_FILTER, period: 'custom', from: '2026-05-01', to: '2026-04-30' })).toBeNull()
  })
})

describe('numbers', () => {
  it('matches hand-computed values', () => {
    expect(mean([])).toBeNull()
    expect(deviation([5])).toBeNull()
    expect(deviation([2, 4, 4, 4, 5, 5, 7, 9])).toBeCloseTo(Math.sqrt(32 / 7), 10)
    expect(quantile([4, 1, 3, 2], 0.25)).toBe(1.75)
    expect(quantile([1, 2, 3], 0.5)).toBe(2)
    expect(quantile([], 0.5)).toBeNull()
  })
})

describe('opponent strength', () => {
  it('uses the Elo formula', () => {
    expect(eloExpected(0)).toBe(0.5)
    expect(eloExpected(400)).toBeCloseTo(1 / 11, 10)
    expect(eloExpected(-200)).toBeCloseTo(0.7597, 4)
  })
  it('puts edges in the right band', () => {
    expect([-201, -200, -199, -100, -99, 0, 99, 100, 199, 200].map(bandOf)).toEqual(['lower200', 'lower200', 'lower100', 'lower100', 'even', 'even', 'even', 'higher100', 'higher100', 'higher200'])
    expect([-100, -99, 99, 100].map(strengthOf)).toEqual(['lower', 'similar', 'similar', 'higher'])
  })
  it('compares actual and expected points over the same finished games with both ratings', () => {
    const games = [
      rated('a', 1500, 1900, { result: '1-0' }),
      rated('b', 1500, 1500, { result: '1/2-1/2' }),
      rated('open', 1500, 1500, { result: '*' }),
      storedGame({ id: 'unrated' }),
      storedGame({ id: 'half', whiteRating: 1500 }),
      rated('nobody', 1500, 1500, { userSide: null }),
    ]
    const { total, bands, unrated } = byStrength(games, reviewByGame([review('a', 90)]))
    expect(total).toMatchObject({ games: 2, win: 1, draw: 1, score: 0.75, gap: 200, accuracy: 90, reviewed: 1 })
    expect(total.expected).toBeCloseTo((1 / 11 + 0.5) / 2, 10)
    expect(total.surplus).toBeCloseTo(1.5 - 1 / 11 - 0.5, 10)
    expect(bands.map((band) => band.games)).toEqual([0, 0, 1, 0, 1])
    expect(bands[0]).toMatchObject({ score: null, expected: null, surplus: null, accuracy: null })
    expect(unrated).toBe(2)
  })
  it('reads the difference from the side the user played', () => {
    expect(ratingGap(rated('x', 1500, 1700, { userSide: 'b' }))).toBe(-200)
    expect(ratingGap(storedGame())).toBeNull()
  })
  it('never averages two pools and leaves PGN ratings out', () => {
    const games = [rated('a', 1500, 1600), rated('b', 1510, 1700), rated('c', 1000, 1100, { source: 'chesscom' }), rated('d', 2000, 2100, { source: 'pgn' })]
    expect(opponentPools(games)).toEqual([
      { source: 'lichess', speed: 'blitz', games: 2, opponent: 1650, own: 1505, highest: 1700 },
      { source: 'chesscom', speed: 'blitz', games: 1, opponent: 1100, own: 1000, highest: 1100 },
    ])
  })
  it('ranks upsets by the difference inside the game, not by the rating', () => {
    const games = [rated('far', 1000, 1300), rated('strong', 2000, 2050), rated('even', 1500, 1500), rated('fail', 1500, 1200, { result: '0-1' }), rated('fine', 1500, 1700, { result: '0-1' })]
    const { wins, losses } = surprises(games)
    expect(wins.map((row) => [row.game.id, row.gap])).toEqual([['far', 300], ['strong', 50]])
    expect(losses.map((row) => row.game.id)).toEqual(['fail'])
  })
  it('lists players met twice, per site, without placeholders or the computer', () => {
    const game = (id: string, black: string, change: Partial<StoredGame> = {}) => storedGame({ id, black, ...change })
    const rows = frequentOpponents([
      game('1', 'Rival', { playedAt: 1 }), game('2', 'rival', { playedAt: 2, result: '0-1' }), game('3', 'Rival', { source: 'chesscom' }),
      game('4', '?'), game('5', '?'), game('6', 'Bot', { source: 'computer' }), game('7', 'Bot', { source: 'computer' }), game('8', 'Once'), game('9', 'Rival', { result: '*' }),
    ])
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ name: 'rival', source: 'lichess', games: 2, win: 1, loss: 1, score: 0.5, last: 2 })
  })
})

describe('spread of game accuracy', () => {
  const games = Array.from({ length: 20 }, (_, index) => storedGame({ id: `g${index}`, playedAt: on(1, index + 1) }))
  const map = reviewByGame(games.map((game, index) => review(game.id, 61 + index * 2)))
  const rows = gameAccuracies(games, map)
  it('gives quartiles, deviation and tenths', () => {
    // 61, 63 … 99: mean 80, sum of squares 4 * 665.
    expect(accuracySpread(rows)).toMatchObject({ games: 20, mean: 80, median: 80, lowerQuartile: 70.5, upperQuartile: 89.5 })
    expect(accuracySpread(rows)!.deviation).toBeCloseTo(Math.sqrt(2660 / 19), 10)
    expect(bestAndWorst(rows)).toMatchObject({ count: 2, best: { mean: 98 }, worst: { mean: 62 } })
  })
  it('stays silent below the minimum and with nothing to read', () => {
    expect(accuracySpread(rows.slice(0, 9))).toBeNull()
    expect(bestAndWorst(rows.slice(0, 19))).toBeNull()
    expect(accuracyBins([])).toEqual([])
    expect(gameAccuracies([storedGame({ userSide: null })], reviewByGame([review('g1', 50)]))).toEqual([])
  })
  it('puts 100 in the last bin and keeps empty bins between', () => {
    const bins = accuracyBins([100, 95, 80].map((accuracy) => ({ game: storedGame(), accuracy })))
    expect(bins.map((bin) => [bin.from, bin.games])).toEqual([[80, 1], [85, 0], [90, 0], [95, 2]])
  })
  it('averages over the chosen number of games', () => {
    expect(accuracyTrend(games, map, 2).at(-1)!.average).toBe(98)
    expect(accuracyTrend(games, map, 1).at(-1)!.average).toBe(99)
    expect(accuracyTrend(games, map).at(-1)!.average).toBe(95)
  })
})

describe('games without a blunder', () => {
  it('finds runs and skips games that were not reviewed', () => {
    const ids = ['a', 'b', 'x', 'c', 'd', 'e']
    const games = ids.map((id, index) => storedGame({ id, playedAt: on(1, index + 1) }))
    const map = reviewByGame([review('a', 80), review('b', 80), review('c', 80), review('d', 40, ['best', 'blunder']), review('e', 80)])
    expect(blunderFree(games, map)).toEqual({ reviewed: 5, clean: 4, undated: 0, current: 1, runs: [{ games: 3, from: on(1, 1), to: on(1, 4) }, { games: 1, from: on(1, 6), to: on(1, 6) }] })
  })
  it("ignores the opponent's blunders and empty data", () => {
    const map = reviewByGame([storedReview({ moves: [reviewedMove(), reviewedMove({ side: 'b', classification: 'blunder' })] })])
    expect(blunderFree([storedGame()], map)).toMatchObject({ reviewed: 1, clean: 1 })
    expect(blunderFree([], new Map())).toEqual({ reviewed: 0, clean: 0, undated: 0, current: 0, runs: [] })
  })
  it('counts undated games in the share but never in a run', () => {
    const games = [storedGame({ id: 'u', playedAt: 0 }), storedGame({ id: 'v', playedAt: 0 }), storedGame({ id: 'a', playedAt: on(1, 1) })]
    const map = reviewByGame([review('u', 80), review('v', 80, ['blunder']), review('a', 80)])
    expect(blunderFree(games, map)).toEqual({ reviewed: 3, clean: 2, undated: 2, current: 1, runs: [{ games: 1, from: on(1, 1), to: on(1, 1) }] })
  })
})

describe('errors over time', () => {
  it('pools moves per month and keeps empty months', () => {
    const games = [storedGame({ id: 'a', playedAt: on(1, 10) }), storedGame({ id: 'b', playedAt: on(1, 20) }), storedGame({ id: 'c', playedAt: on(5, 1) }), storedGame({ id: 'u', playedAt: 0 })]
    const map = reviewByGame([review('a', 80, ['best', 'blunder', 'mistake']), review('b', 80, ['missed']), review('c', 80, ['inaccuracy', 'good']), review('u', 80)])
    const { unit, buckets, undated } = errorsOverTime(games, map)
    expect(unit).toBe('month')
    expect(undated).toBe(1)
    expect(buckets.map((bucket) => bucket.moves)).toEqual([4, 0, 0, 0, 2])
    expect(buckets[0]).toMatchObject({ start: new Date(2026, 0, 1).getTime(), games: 2, blunder: 1, mistake: 1, missed: 1, inaccuracy: 0 })
  })
  it('uses weeks that start on Monday for short spans, across a clock change', () => {
    const games = [storedGame({ id: 'a', playedAt: on(3, 22) }), storedGame({ id: 'b', playedAt: on(4, 6) })]
    const { unit, buckets } = errorsOverTime(games, reviewByGame([review('a', 80), review('b', 80)]))
    expect(unit).toBe('week')
    expect(buckets.map((bucket) => new Date(bucket.start).getDay())).toEqual([1, 1, 1, 1])
  })
  it('moves from weeks to months when most weeks are too thin for a rate', () => {
    const games = [2, 9, 16, 23].map((day) => storedGame({ id: `m${day}`, playedAt: on(3, day) }))
    const moves = Array<MoveClass>(40).fill('good')
    const { unit, buckets } = errorsOverTime(games, reviewByGame(games.map((game) => review(game.id, 80, moves))))
    expect(unit).toBe('month')
    expect(buckets.map((bucket) => bucket.moves)).toEqual([160])
  })
  it('is empty without reviews', () => {
    expect(errorsOverTime([storedGame()], new Map()).buckets).toEqual([])
  })
})

describe('comparing periods', () => {
  const list = (prefix: string, wins: number, losses: number, change: Partial<StoredGame> = {}) =>
    Array.from({ length: wins + losses }, (_, index) => rated(`${prefix}${index}`, 1500, 1600, { result: index < wins ? '1-0' : '0-1', ...change }))
  it('measures score with the standard error of a mean', () => {
    const stats = periodStats(list('a', 5, 5), new Map())
    expect(stats.score).toMatchObject({ value: 0.5, sample: 10, enough: true })
    expect(stats.score.error).toBeCloseTo(Math.sqrt(2.5 / 9 / 10), 10)
    expect(stats.accuracy).toEqual({ value: null, error: null, sample: 0, units: 0, enough: false })
    expect(stats.gap.value).toBe(100)
    expect(stats.opponent).toEqual({ pool: 'lichess|blitz', value: 1600 })
  })
  it('gives no average opponent for mixed pools', () => {
    expect(periodStats([...list('a', 5, 5), ...list('b', 1, 0, { source: 'chesscom' })], new Map()).opponent).toBeNull()
    expect(periodStats([...list('a', 5, 5), ...list('b', 1, 0, { source: 'pgn' })], new Map()).opponent).toBeNull()
  })
  it('counts errors per 100 moves over all moves', () => {
    const games = [storedGame({ id: 'a' }), storedGame({ id: 'b' })]
    const { errors } = periodStats(games, reviewByGame([review('a', 80, ['blunder']), review('b', 80, ['best', 'best', 'best'])]))
    expect(errors).toMatchObject({ value: 25, sample: 4, enough: false })
  })
  it('asks more of small samples', () => {
    // Two-sided 5% points of Student's t from the usual tables.
    expect(chanceLimit(8)).toBeCloseTo(2.306, 1)
    expect(chanceLimit(18)).toBeCloseTo(2.101, 2)
    expect(chanceLimit(Infinity)).toBe(1.96)
    const measure = (value: number, units: number): Measure => ({ value, error: 1, sample: units, units, enough: true })
    expect(compareMeasures(measure(3, 5), measure(0, 5), 'up').verdict).toBe('chance')
    expect(compareMeasures(measure(3, 50), measure(0, 50), 'up').verdict).toBe('better')
  })
  it('judges only real differences with enough games on both sides', () => {
    const measure = (value: number | null, error = 0.05, enough = true): Measure => ({ value, error, sample: 10, units: 10, enough })
    expect(compareMeasures(measure(0.7), measure(0.5), 'up').verdict).toBe('better')
    expect(compareMeasures(measure(0.7), measure(0.5), 'down').verdict).toBe('worse')
    expect(compareMeasures(measure(0.7), measure(0.5)).verdict).toBe('higher')
    expect(compareMeasures(measure(0.6), measure(0.5), 'up').verdict).toBe('chance')
    expect(compareMeasures(measure(0.9), measure(0.1, 0.05, false), 'up').verdict).toBe('few')
    expect(compareMeasures(measure(null), measure(0.5))).toEqual({ change: null, verdict: 'few' })
  })
  it('handles a period with nothing in it', () => {
    expect(periodStats([], new Map())).toMatchObject({ games: 0, score: { value: null, enough: false }, errors: { value: null }, opponent: null })
  })
})

describe('rating summary', () => {
  it('finds the change and the first peak and low', () => {
    const points = [1500, 1520, 1480, 1520, 1510].map((rating, index) => ({ gameId: `g${index}`, at: index + 1, rating }))
    expect(ratingSummary(points)).toEqual({ games: 5, first: 1500, latest: 1510, change: 10, high: points[1], low: points[2] })
    expect(ratingSummary([])).toBeNull()
  })
})

describe('axes', () => {
  it('has round values and calendar dates', () => {
    expect(niceTicks(0, 20)).toEqual([0, 5, 10, 15, 20])
    expect(timeTicks(on(1, 10), on(6, 10), 6).map((tick) => tick.label)).toEqual(['Feb', 'Mar', 'Apr', 'May', 'Jun'])
    expect(timeTicks(on(1, 10), on(1, 10))).toEqual([])
    expect(timeTicks(new Date(2016, 5, 1).getTime(), on(6, 1), 6).map((tick) => tick.label)).toEqual(['2018', '2020', '2022', '2024', '2026'])
    for (const days of [1, 5, 20, 90, 400, 3000, 9000]) expect(timeTicks(on(1, 1), on(1, 1) + days * DAY, 5).length).toBeLessThanOrEqual(6)
  })
})
