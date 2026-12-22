import type { ReviewedMove, Speed, StoredGame, StoredReview } from '@/types'
import { isError } from '@/features/analysis/method'
import { displayKind, type DisplayKind } from '@/features/analysis/display'
import { results, userAccuracy, type Results } from '@/features/stats/aggregate'
import type { RatingHistory, RatingSite } from '@/features/stats/reports'
import { DAY } from './practice'

export const PERIODS = [7, 30, 90] as const
export type Period = (typeof PERIODS)[number]

/** Games needed in both periods before a difference is shown. */
export const MIN_COMPARED = 5

export interface Measured {
  value: number | null
  games: number
}

export interface Span {
  results: Results
  accuracy: Measured
}

export interface Form {
  now: Span
  before: Span
  all: Span
  /** Later minus earlier, or null when either period has too few games. */
  scoreChange: number | null
  accuracyChange: number | null
  /** Games left out of both periods because their date is unknown. */
  undated: number
}

function span(games: readonly StoredGame[], reviews: Map<string, StoredReview>): Span {
  const values = games.map((game) => userAccuracy(game, reviews.get(game.id))).filter((value): value is number => value !== null)
  return { results: results(games), accuracy: { value: values.length ? values.reduce((a, b) => a + b, 0) / values.length : null, games: values.length } }
}

/** The last `days` days against the same number of days before them. Takes games whose side is known. */
export function recentForm(own: readonly StoredGame[], reviews: Map<string, StoredReview>, days: number, now: number = Date.now()): Form {
  const start = now - days * DAY
  const dated = own.filter((game) => game.playedAt !== 0)
  const latest = span(dated.filter((game) => game.playedAt > start && game.playedAt <= now), reviews)
  const before = span(dated.filter((game) => game.playedAt > start - days * DAY && game.playedAt <= start), reviews)
  const change = (a: number | null, b: number | null, enough: boolean) => (enough && a !== null && b !== null ? a - b : null)
  return {
    now: latest,
    before,
    all: span(own, reviews),
    scoreChange: change(latest.results.score, before.results.score, Math.min(latest.results.games, before.results.games) >= MIN_COMPARED),
    accuracyChange: change(latest.accuracy.value, before.accuracy.value, Math.min(latest.accuracy.games, before.accuracy.games) >= MIN_COMPARED),
    undated: own.length - dated.length,
  }
}

export interface Pool {
  source: RatingSite
  speed: Speed
  rating: number
  games: number
  /** Rated games in the period. */
  recent: number
  /** Since the last game before the period, or null without a game on both sides of its start. */
  change: number | null
}

/** Where each rating pool stands. Pools are never compared with each other. */
export function ratingPools(histories: readonly RatingHistory[], days: number, now: number = Date.now()): Pool[] {
  const start = now - days * DAY
  return histories.flatMap(({ source, speed, points }) => {
    const latest = points.at(-1)
    if (!latest) return []
    const earlier = points.findLast((point) => point.at <= start)
    const recent = points.filter((point) => point.at > start).length
    return [{ source, speed, rating: latest.rating, games: points.length, recent, change: earlier && recent ? latest.rating - earlier.rating : null }]
  })
}

/** The user's costliest inaccuracy or worse in one game. */
export function keyMistake(game: StoredGame, review: StoredReview | undefined): { move: ReviewedMove; kind: DisplayKind } | null {
  if (!review || !game.userSide) return null
  let worst: ReviewedMove | null = null
  for (const move of review.moves) {
    if (move.side === game.userSide && isError(displayKind(move)) && (!worst || move.loss > worst.loss)) worst = move
  }
  return worst && { move: worst, kind: displayKind(worst) }
}
