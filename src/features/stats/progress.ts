import { userResult } from '@/features/chess/library'
import type { StoredGame, StoredReview } from '@/types'
import { ratingGap } from './aggregate'
import { addErrors, errorCount, gameAccuracies } from './consistency'
import { mean } from './numbers'
import { opponentPools } from './opponents'
import type { RatingPoint } from './reports'

/** Smallest samples in each of the two periods before a difference is judged. */
export const PROGRESS_MINIMUM = {
  /** Finished games, for the score and the opponents. */
  games: 10,
  /** Reviewed games, for accuracy and errors. */
  reviews: 5,
  /** Reviewed moves of the user, for errors. */
  moves: 100,
} as const

/**
 * A difference is called real when luck alone would reach it about once in 20 times. That is 1.96
 * standard errors for large samples and more for small ones: Student's t, by its usual series.
 */
export function chanceLimit(freedom: number): number {
  const z = 1.96
  return z + (z ** 3 + z) / (4 * freedom) + (5 * z ** 5 + 16 * z ** 3 + 3 * z) / (96 * freedom ** 2)
}

export interface RatingSummary {
  games: number
  first: number
  latest: number
  change: number
  high: RatingPoint
  low: RatingPoint
}

/** Summary of one rating pool. The points must be in order of time. The first of equal highs and lows counts. */
export function ratingSummary(points: readonly RatingPoint[]): RatingSummary | null {
  const first = points[0]
  const latest = points.at(-1)
  if (!first || !latest) return null
  return {
    games: points.length,
    first: first.rating,
    latest: latest.rating,
    change: latest.rating - first.rating,
    high: points.reduce((a, b) => (b.rating > a.rating ? b : a)),
    low: points.reduce((a, b) => (b.rating < a.rating ? b : a)),
  }
}

export interface Measure {
  value: number | null
  /** Standard error of the value. Null when it cannot be estimated. */
  error: number | null
  /** What the value rests on: games, reviewed games, or moves for errors. */
  sample: number
  /** Games the standard error was estimated from. */
  units: number
  enough: boolean
}

/** Sum of tops over sum of bottoms, with the usual standard error of a ratio. Whole games are the units, because moves of one game are not independent. */
function ratio(rows: readonly { top: number; bottom: number }[], scale: number): { value: number | null; error: number | null } {
  const bottom = rows.reduce((sum, row) => sum + row.bottom, 0)
  if (!bottom) return { value: null, error: null }
  const rate = rows.reduce((sum, row) => sum + row.top, 0) / bottom
  const n = rows.length
  const spread = rows.reduce((sum, row) => sum + (row.top - rate * row.bottom) ** 2, 0)
  return { value: rate * scale, error: n < 2 ? null : (Math.sqrt((n / (n - 1)) * spread) / bottom) * scale }
}

const average = (values: readonly number[]) => ratio(values.map((top) => ({ top, bottom: 1 })), 1)

export interface PeriodStats {
  /** Every game in the period, unfinished ones included. */
  games: number
  score: Measure
  accuracy: Measure
  /** Inaccuracies, mistakes, missed opportunities and blunders per 100 reviewed moves. */
  errors: Measure
  /** Mean of opponent minus own rating. Safe across sites, because each difference is taken inside one game. */
  gap: Measure
  /** Mean opponent rating, only when every rated game comes from one site and one time control. */
  opponent: { pool: string; value: number } | null
}

export function periodStats(games: readonly StoredGame[], reviews: Map<string, StoredReview>): PeriodStats {
  const points = games.flatMap((game) => {
    const result = userResult(game)
    return result ? [result === 'win' ? 1 : result === 'draw' ? 0.5 : 0] : []
  })
  const accuracies = gameAccuracies(games, reviews).map((row) => row.accuracy)
  const reviewed = games
    .map((game) => addErrors({ games: 0, moves: 0, blunder: 0, missed: 0, mistake: 0, inaccuracy: 0 }, game, reviews.get(game.id)))
    .filter((row) => row.moves > 0)
  const moves = reviewed.reduce((sum, row) => sum + row.moves, 0)
  const gaps = games.map(ratingGap).filter((gap): gap is number => gap !== null)
  const pools = opponentPools(games)
  const single = pools.length === 1 && pools[0]!.games === gaps.length ? pools[0]! : null
  return {
    games: games.length,
    score: { ...average(points), sample: points.length, units: points.length, enough: points.length >= PROGRESS_MINIMUM.games },
    accuracy: { ...average(accuracies), sample: accuracies.length, units: accuracies.length, enough: accuracies.length >= PROGRESS_MINIMUM.reviews },
    errors: {
      ...ratio(
        reviewed.map((row) => ({ top: errorCount(row), bottom: row.moves })),
        100,
      ),
      sample: moves,
      units: reviewed.length,
      enough: moves >= PROGRESS_MINIMUM.moves && reviewed.length >= PROGRESS_MINIMUM.reviews,
    },
    gap: { value: mean(gaps), error: average(gaps).error, sample: gaps.length, units: gaps.length, enough: gaps.length >= PROGRESS_MINIMUM.games },
    opponent: single && { pool: `${single.source}|${single.speed}`, value: single.opponent },
  }
}

export type Verdict = 'better' | 'worse' | 'higher' | 'lower' | 'chance' | 'few'

export interface Change {
  change: number | null
  verdict: Verdict
}

/** Compares two measures. `good` says which direction is an improvement; leave it out for measures that are neither. */
export function compareMeasures(now: Measure, before: Measure, good?: 'up' | 'down'): Change {
  const change = now.value === null || before.value === null ? null : now.value - before.value
  if (change === null || !now.enough || !before.enough || now.error === null || before.error === null) return { change, verdict: 'few' }
  const spread = Math.hypot(now.error, before.error)
  // Welch's degrees of freedom: the two periods may differ in size and in spread.
  const freedom = spread ? spread ** 4 / (now.error ** 4 / (now.units - 1) + before.error ** 4 / (before.units - 1)) : Infinity
  if (Math.abs(change) <= chanceLimit(freedom) * spread) return { change, verdict: 'chance' }
  if (!good) return { change, verdict: change > 0 ? 'higher' : 'lower' }
  return { change, verdict: change > 0 === (good === 'up') ? 'better' : 'worse' }
}
