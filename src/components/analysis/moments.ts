import { displayKind, type DisplayKind } from '@/features/analysis/display'
import { isSerious } from '@/features/analysis/method'
import type { ReviewedMove, Side, StoredReview } from '@/types'

export interface MomentFilter {
  side: Side | null
  kind: DisplayKind | null
}

export const NO_FILTER: MomentFilter = { side: null, kind: null }

export const passes = (move: ReviewedMove, { side, kind }: MomentFilter) => (side === null || move.side === side) && (kind === null || displayKind(move) === kind)

/** Every mistake, missed opportunity and blunder, every brilliant and great move, and the critical moments of the review. */
export function keyMoments(review: StoredReview, filter: MomentFilter = NO_FILTER): ReviewedMove[] {
  const critical = new Set(review.critical)
  return review.moves.filter((move) => {
    const kind = displayKind(move)
    return (critical.has(move.ply) || isSerious(kind) || kind === 'brilliant' || kind === 'great') && passes(move, filter)
  })
}

/** Half-move of the next or previous key moment as seen from `ply`, or null at the end of the list. */
export function stepMoment(moments: readonly ReviewedMove[], ply: number, direction: 1 | -1): number | null {
  const found = direction === 1 ? moments.find((move) => move.ply > ply) : moments.findLast((move) => move.ply < ply)
  return found?.ply ?? null
}
