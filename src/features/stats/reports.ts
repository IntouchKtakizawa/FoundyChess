import { userResult } from '@/features/chess/library'
import { parsePgn } from '@/features/chess/pgn'
import { mainline } from '@/features/chess/tree'
import { expectedFor } from '@/features/engine/score'
import { userRating } from '@/features/games/view'
import type { Side, Speed, StoredGame, StoredReview } from '@/types'
import { dayKey } from '@/utils'
import { results, userAccuracy, type Results } from './aggregate'

export interface RatingPoint {
  gameId: string
  at: number
  rating: number
}

/**
 * Ratings as the sites wrote them into the games. Different time controls have different
 * ratings, so with no time control chosen the one with most games is shown, and it is named.
 */
export function ratingSeries(games: readonly StoredGame[], speed: Speed | 'all'): { speed: Speed | null; points: RatingPoint[] } {
  const rated = games.filter((game) => userRating(game) !== null)
  let chosen: Speed | null = speed === 'all' ? null : speed
  if (!chosen) {
    const counts = new Map<Speed, number>()
    for (const game of rated) counts.set(game.speed, (counts.get(game.speed) ?? 0) + 1)
    chosen = [...counts].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null
  }
  const points = rated
    .filter((game) => game.speed === chosen)
    .sort((a, b) => a.playedAt - b.playedAt)
    .map((game) => ({ gameId: game.id, at: game.playedAt, rating: userRating(game)! }))
  return { speed: chosen, points }
}

export interface SideRow extends Results {
  side: Side
  accuracy: number | null
  reviewed: number
}

export function bySide(games: readonly StoredGame[], reviews: Map<string, StoredReview>): SideRow[] {
  return (['w', 'b'] as const).map((side) => {
    const list = games.filter((game) => game.userSide === side)
    const accuracies = list.map((game) => userAccuracy(game, reviews.get(game.id))).filter((value): value is number => value !== null)
    return { side, ...results(list), accuracy: accuracies.length ? accuracies.reduce((a, b) => a + b, 0) / accuracies.length : null, reviewed: accuracies.length }
  })
}

export interface ActivityDay {
  key: string
  date: number
  games: number
}

/** Games per local day for the last `weeks` whole weeks, Monday first, ending with the week of `now`. */
export function activity(games: readonly StoredGame[], weeks = 18, now: number = Date.now()): ActivityDay[][] {
  const counts = new Map<string, number>()
  for (const game of games) counts.set(dayKey(game.playedAt), (counts.get(dayKey(game.playedAt)) ?? 0) + 1)
  const today = new Date(now)
  today.setHours(12, 0, 0, 0)
  const monday = new Date(today)
  monday.setDate(today.getDate() - ((today.getDay() + 6) % 7) - (weeks - 1) * 7)
  return Array.from({ length: weeks }, (_, week) =>
    Array.from({ length: 7 }, (_, day) => {
      const date = new Date(monday)
      date.setDate(monday.getDate() + week * 7 + day)
      return { key: dayKey(date.getTime()), date: date.getTime(), games: counts.get(dayKey(date.getTime())) ?? 0 }
    }),
  )
}

export interface Conversion {
  /** Reviewed games in which the user stood clearly better at some point after move 10. */
  winning: { games: number; won: number; drawn: number; lost: number }
  /** Reviewed games in which the user stood clearly worse at some point after move 10. */
  losing: { games: number; saved: number }
  reviewed: number
}

/** "Clearly" is an expected score of at least 0.8 (or at most 0.2), from the engine review. */
export const CLEAR = 0.8

export function conversion(games: readonly StoredGame[], reviews: Map<string, StoredReview>): Conversion {
  const out: Conversion = { winning: { games: 0, won: 0, drawn: 0, lost: 0 }, losing: { games: 0, saved: 0 }, reviewed: 0 }
  for (const game of games) {
    const review = reviews.get(game.id)
    const result = userResult(game)
    if (!review || !game.userSide || !result) continue
    out.reviewed += 1
    const late = review.moves.filter((move) => move.ply > 20).map((move) => expectedFor(move.score, game.userSide!))
    if (late.some((value) => value >= CLEAR)) {
      out.winning.games += 1
      if (result === 'win') out.winning.won += 1
      else if (result === 'draw') out.winning.drawn += 1
      else out.winning.lost += 1
    }
    if (late.some((value) => value <= 1 - CLEAR)) {
      out.losing.games += 1
      if (result !== 'loss') out.losing.saved += 1
    }
  }
  return out
}

export interface TimeUse {
  /** Games whose PGN carries clock times for the user's moves. */
  withClocks: number
  total: number
  /** Mean seconds the user spent per move, by move number range. */
  perMove: { label: string; seconds: number; moves: number }[]
  /** Games in which the user's clock fell below a tenth of the starting time. */
  lowTime: { games: number; scoreLow: number | null; scoreOther: number | null }
}

const RANGES = [
  { label: 'Moves 1 to 10', from: 1, to: 10 },
  { label: 'Moves 11 to 25', from: 11, to: 25 },
  { label: 'Move 26 and later', from: 26, to: Infinity },
]

/** Time spent is the drop of the user's own clock plus the increment. Needs [%clk] comments in the PGN. */
export function timeUse(games: readonly StoredGame[]): TimeUse {
  const sums = RANGES.map(() => ({ seconds: 0, moves: 0 }))
  let withClocks = 0
  const low: StoredGame[] = []
  const other: StoredGame[] = []
  for (const game of games) {
    const [base, increment] = (/^(\d+)(?:\+(\d+))?$/.exec(game.timeControl ?? '') ?? []).slice(1).map(Number) as [number?, number?]
    if (!game.userSide || !base) continue
    let nodes
    try {
      nodes = mainline(parsePgn(game.pgn)).slice(1)
    } catch {
      continue
    }
    let previous = base
    let lowest = base
    let seen = 0
    nodes.forEach((node, index) => {
      if ((index % 2 === 0) !== (game.userSide === 'w') || node.clock === undefined) return
      const move = Math.floor(index / 2) + 1
      const spent = Math.max(0, previous - node.clock + (increment ?? 0))
      const range = RANGES.findIndex((item) => move >= item.from && move <= item.to)
      sums[range]!.seconds += spent
      sums[range]!.moves += 1
      previous = node.clock
      lowest = Math.min(lowest, node.clock)
      seen += 1
    })
    if (!seen) continue
    withClocks += 1
    if (userResult(game)) (lowest < base / 10 ? low : other).push(game)
  }
  return {
    withClocks,
    total: games.length,
    perMove: RANGES.map((range, index) => ({ label: range.label, seconds: sums[index]!.moves ? sums[index]!.seconds / sums[index]!.moves : 0, moves: sums[index]!.moves })),
    lowTime: { games: low.length, scoreLow: results(low).score, scoreOther: results(other).score },
  }
}
