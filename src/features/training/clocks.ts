import { parsePgn } from '@/features/chess/pgn'
import { mainline } from '@/features/chess/tree'
import { phaseOfMove, plyOffset } from '@/features/stats/aggregate'
import { sideClocks, TIME_RULES } from '@/features/stats/time'
import type { ReviewedMove, StoredGame, StoredReview } from '@/types'

const CLOCK = /\[%clk\s+(\d+):(\d{1,2}):(\d{1,2}(?:\.\d+)?)\]/g
const cache = new WeakMap<StoredGame, (number | undefined)[]>()

/**
 * Seconds left after each half-move of the main line, or an empty list without clock times.
 * A PGN with one clock per half-move and no variations is read without replaying the game, which
 * keeps hundreds of games fast. Anything else goes through the full parser.
 */
export function clockTimes(game: StoredGame): (number | undefined)[] {
  const known = cache.get(game)
  if (known) return known
  let times: (number | undefined)[] = []
  if (game.pgn.includes('[%clk')) {
    const found = [...game.pgn.matchAll(CLOCK)].map((match) => Number(match[1]) * 3600 + Number(match[2]) * 60 + Number(match[3]))
    const moves = game.pgn.replace(/^\s*\[\w+\s+"(?:[^"\\]|\\.)*"\]\s*$/gm, '').replace(/\{[^}]*\}/g, '')
    if (found.length === game.plies && !moves.includes('(')) times = found
    else {
      try {
        times = mainline(parsePgn(game.pgn)).slice(1).map((node) => node.clock)
      } catch {
        times = []
      }
    }
  }
  cache.set(game, times)
  return times
}

/** The player's clock during a reviewed game, by the same rules as Reports. Null when the game cannot tell. */
export interface ReviewClock {
  /** Seconds at the start. Half of the time control after a berserk. */
  start: number
  /** Seconds left when the player had to choose each of their moves, by ply. */
  before: Map<number, number>
}

export function timeBefore(game: StoredGame, review: StoredReview): ReviewClock | null {
  const times = clockTimes(game)
  if (!game.userSide || times.length !== review.moves.length) return null
  const offset = plyOffset(review)
  const sides = sideClocks(
    game,
    review.moves.map((move, index) => ({ ply: move.ply, move: Math.ceil((move.ply + offset) / 2), side: move.side, phase: phaseOfMove(review, move), uci: move.uci, after: times[index] ?? null })),
    game.source === 'lichess' || /lichess\.org/i.test(game.pgn),
  )
  const own = sides?.[game.userSide]
  if (!own?.moves.some((move) => move.after !== null)) return null
  const before = new Map<number, number>()
  own.moves.forEach((move, index) => {
    const left = index ? move.before : own.start
    if (left !== null) before.set(move.ply, left)
  })
  return { start: own.start, before }
}

/** Whether the player was short of time when choosing a move. Null when unknown. */
export function shortOfTime(clock: ReviewClock | null, move: Pick<ReviewedMove, 'ply'>): boolean | null {
  const left = clock?.before.get(move.ply)
  return left === undefined ? null : left < clock!.start * TIME_RULES.trouble
}
