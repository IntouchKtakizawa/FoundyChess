import { parsePgn } from '@/features/chess/pgn'
import { mainline } from '@/features/chess/tree'
import type { ReviewedMove, StoredGame, StoredReview } from '@/types'

/** A player is short of time below this share of the starting time. Reports uses the same tenth. */
export const LOW_CLOCK_SHARE = 0.1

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

/** Seconds on the player's clock when they had to choose each of their moves, by ply. Null when the game cannot tell. */
export function timeBefore(game: StoredGame, review: StoredReview): Map<number, number> | null {
  const base = Number(/^(\d+)(?:\+\d+)?$/.exec(game.timeControl ?? '')?.[1])
  const times = clockTimes(game)
  if (!base || !game.userSide || times.length !== review.moves.length) return null
  const left = new Map<number, number>()
  let previous: number | undefined = base
  let seen = false
  review.moves.forEach((move, index) => {
    if (move.side !== game.userSide) return
    if (previous !== undefined) left.set(move.ply, previous)
    previous = times[index]
    seen ||= previous !== undefined
  })
  return seen ? left : null
}

/** Whether the player was short of time when choosing a move. Null when unknown. */
export function shortOfTime(game: StoredGame, before: Map<number, number> | null, move: Pick<ReviewedMove, 'ply'>): boolean | null {
  const left = before?.get(move.ply)
  if (left === undefined) return null
  return left < Number.parseInt(game.timeControl!, 10) * LOW_CLOCK_SHARE
}
