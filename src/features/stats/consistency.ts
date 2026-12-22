import type { Side, StoredGame, StoredReview } from '@/types'
import { userAccuracy } from './aggregate'
import { deviation, mean, quantile } from './numbers'

/** Smallest samples behind each figure. Below them the figure is not shown. */
export const CONSISTENCY_MINIMUM = {
  /** Reviewed games for the spread and the share of games without a blunder. */
  games: 10,
  /** Reviewed games for the best and worst tenth, so that a tenth is at least two games. */
  tenth: 20,
  /** Reviewed moves of the user in one stretch of time. */
  bucketMoves: 100,
} as const

export interface GameAccuracy {
  game: StoredGame
  accuracy: number
}

/** Accuracy of the user in each reviewed game, in the order given. */
export function gameAccuracies(games: readonly StoredGame[], reviews: Map<string, StoredReview>): GameAccuracy[] {
  return games.flatMap((game) => {
    const accuracy = userAccuracy(game, reviews.get(game.id))
    return accuracy === null ? [] : [{ game, accuracy }]
  })
}

export interface Spread {
  games: number
  mean: number
  /** Sample standard deviation of game accuracy. */
  deviation: number
  lowerQuartile: number
  median: number
  upperQuartile: number
}

/** How far game accuracy moves from game to game. Null below the minimum. */
export function accuracySpread(rows: readonly GameAccuracy[]): Spread | null {
  if (rows.length < CONSISTENCY_MINIMUM.games) return null
  const values = rows.map((row) => row.accuracy)
  return { games: values.length, mean: mean(values)!, deviation: deviation(values)!, lowerQuartile: quantile(values, 0.25)!, median: quantile(values, 0.5)!, upperQuartile: quantile(values, 0.75)! }
}

export interface AccuracyBin {
  from: number
  to: number
  games: number
}

/** Games per five accuracy points, from the lowest to the highest bin in use. A bin includes its lower end; the last also includes 100. */
export function accuracyBins(rows: readonly GameAccuracy[], size = 5): AccuracyBin[] {
  if (!rows.length) return []
  const last = Math.ceil(100 / size) - 1
  const bins = rows.map((row) => Math.min(last, Math.max(0, Math.floor(row.accuracy / size))))
  const low = Math.min(...bins)
  return Array.from({ length: Math.max(...bins) - low + 1 }, (_, index) => ({
    from: (low + index) * size,
    to: (low + index + 1) * size,
    games: bins.filter((bin) => bin === low + index).length,
  }))
}

export interface Tenths {
  /** Games in each tenth, rounded up. */
  count: number
  best: { mean: number; games: GameAccuracy[] }
  worst: { mean: number; games: GameAccuracy[] }
}

export function bestAndWorst(rows: readonly GameAccuracy[]): Tenths | null {
  if (rows.length < CONSISTENCY_MINIMUM.tenth) return null
  const sorted = [...rows].sort((a, b) => b.accuracy - a.accuracy)
  const count = Math.ceil(rows.length / 10)
  const best = sorted.slice(0, count)
  const worst = sorted.slice(-count).reverse()
  const average = (list: GameAccuracy[]) => mean(list.map((row) => row.accuracy))!
  return { count, best: { mean: average(best), games: best }, worst: { mean: average(worst), games: worst } }
}

const ownMoves = (review: StoredReview | undefined, side: Side | null) => (review && side ? review.moves.filter((move) => move.side === side) : [])

export interface Run {
  games: number
  from: number
  to: number
}

export interface CleanGames {
  /** Reviewed games with at least one move by the user. */
  reviewed: number
  clean: number
  /** Longest runs of consecutive reviewed games without a blunder, longest first. */
  runs: Run[]
  /** Length of the run that reaches the newest reviewed game. */
  current: number
  /** Reviewed games without a date. They count in the share, but have no place in a run. */
  undated: number
}

/** Games that were not reviewed neither break nor lengthen a run, because nothing is known about them. */
export function blunderFree(games: readonly StoredGame[], reviews: Map<string, StoredReview>): CleanGames {
  const runs: Run[] = []
  let open: Run | null = null
  let reviewed = 0
  let clean = 0
  let undated = 0
  for (const game of [...games].sort((a, b) => a.playedAt - b.playedAt)) {
    const moves = ownMoves(reviews.get(game.id), game.userSide)
    if (!moves.length) continue
    const blundered = moves.some((move) => move.classification === 'blunder')
    reviewed += 1
    if (!blundered) clean += 1
    if (game.playedAt === 0 || !Number.isFinite(game.playedAt)) {
      undated += 1
      continue
    }
    if (blundered) {
      open = null
      continue
    }
    if (open) {
      open.games += 1
      open.to = game.playedAt
    } else {
      open = { games: 1, from: game.playedAt, to: game.playedAt }
      runs.push(open)
    }
  }
  return { reviewed, clean, undated, current: open?.games ?? 0, runs: [...runs].sort((a, b) => b.games - a.games || b.to - a.to) }
}

export const ERROR_KINDS = ['blunder', 'missed', 'mistake', 'inaccuracy'] as const
export type ErrorKind = (typeof ERROR_KINDS)[number]

export interface ErrorTotals extends Record<ErrorKind, number> {
  games: number
  moves: number
}

const none = (): ErrorTotals => ({ games: 0, moves: 0, blunder: 0, missed: 0, mistake: 0, inaccuracy: 0 })

export function addErrors(total: ErrorTotals, game: StoredGame, review: StoredReview | undefined): ErrorTotals {
  const moves = ownMoves(review, game.userSide)
  if (!moves.length) return total
  total.games += 1
  total.moves += moves.length
  for (const move of moves) {
    const kind = ERROR_KINDS.find((item) => item === move.classification)
    if (kind) total[kind] += 1
  }
  return total
}

export const errorCount = (row: Record<ErrorKind, number>): number => ERROR_KINDS.reduce((sum, kind) => sum + row[kind], 0)

export type BucketUnit = 'week' | 'month' | 'quarter'

export interface ErrorBucket extends ErrorTotals {
  /** Local start of the week (Monday), month or quarter. */
  start: number
}

/** The local start of the stretch a moment falls in, moved on by `step` stretches. */
function bucketStart(at: number, unit: BucketUnit, step = 0): number {
  const date = new Date(at)
  if (unit === 'week') return new Date(date.getFullYear(), date.getMonth(), date.getDate() - ((date.getDay() + 6) % 7) + step * 7).getTime()
  const size = unit === 'month' ? 1 : 3
  return new Date(date.getFullYear(), Math.floor(date.getMonth() / size) * size + step * size, 1).getTime()
}

/**
 * Errors of the user over time: all errors of a stretch over all reviewed moves of that stretch, not
 * a mean of game rates. Stretches without games stay in the list, so the axis is true to time.
 * Undated games are left out. The unit follows the span, and grows when most stretches would have too
 * few moves for a rate.
 */
export function errorsOverTime(games: readonly StoredGame[], reviews: Map<string, StoredReview>): { unit: BucketUnit; buckets: ErrorBucket[]; undated: number } {
  const reviewed = games.filter((game) => ownMoves(reviews.get(game.id), game.userSide).length > 0)
  const dated = reviewed.filter((game) => game.playedAt !== 0 && Number.isFinite(game.playedAt)).sort((a, b) => a.playedAt - b.playedAt)
  const undated = reviewed.length - dated.length
  if (!dated.length) return { unit: 'month', buckets: [], undated }
  const days = (dated.at(-1)!.playedAt - dated[0]!.playedAt) / 86_400_000
  const units: BucketUnit[] = days <= 100 ? ['week', 'month'] : days <= 750 ? ['month', 'quarter'] : ['quarter']
  const readable = (buckets: ErrorBucket[]) => {
    const used = buckets.filter((bucket) => bucket.games > 0)
    return used.filter((bucket) => bucket.moves >= CONSISTENCY_MINIMUM.bucketMoves).length * 2 >= used.length
  }
  const options = units.map((unit) => ({ unit, buckets: fillBuckets(dated, reviews, unit), undated }))
  return options.find((option) => readable(option.buckets)) ?? options[0]!
}

/** One bucket per stretch from the first game to the last. */
function fillBuckets(dated: readonly StoredGame[], reviews: Map<string, StoredReview>, unit: BucketUnit): ErrorBucket[] {
  const first = dated[0]!.playedAt
  const last = dated.at(-1)!.playedAt
  const buckets = new Map<number, ErrorBucket>()
  const end = bucketStart(last, unit)
  // A library with one stray game from long ago would need hundreds of empty bars, so then only stretches in use are kept.
  if (last - first <= 3650 * 86_400_000) for (let step = 0, start = bucketStart(first, unit); start <= end; start = bucketStart(first, unit, (step += 1))) buckets.set(start, { start, ...none() })
  for (const game of dated) {
    const start = bucketStart(game.playedAt, unit)
    const bucket = buckets.get(start) ?? { start, ...none() }
    addErrors(bucket, game, reviews.get(game.id))
    buckets.set(start, bucket)
  }
  return [...buckets.values()]
}
