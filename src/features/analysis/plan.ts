import type { ReviewDepth, StoredGame, StoredReview } from '@/types'
import { METHOD_VERSION } from './method'
import { REVIEW_PRESETS } from './presets'

export interface ReviewPlan {
  /** Games to review, newest first. */
  games: StoredGame[]
  /** How many of them were never reviewed. The others have an older or less deep review. */
  fresh: number
  renewed: number
  /** Games left alone, and why. */
  upToDate: number
  unfinished: number
  empty: number
}

/** Whether a review at `preset` would improve on the stored one. */
export function needsReview(game: StoredGame, review: StoredReview | undefined, preset: ReviewDepth): boolean {
  // A review of other moves than the ones stored now no longer fits the game.
  if (!review || review.moves.length !== game.plies) return true
  const { depth } = REVIEW_PRESETS[preset]
  // A review made with an older method is renewed, but never replaced by a less deep one.
  return review.methodVersion < METHOD_VERSION ? depth >= review.depth : depth > review.depth
}

/** Sorts out which of `games` a review queue should work on. Reads no PGN, so it is quick for any library. */
export function planReviews(games: readonly StoredGame[], reviews: readonly StoredReview[], preset: ReviewDepth): ReviewPlan {
  const known = new Map(reviews.map((review) => [review.gameId, review]))
  const plan: ReviewPlan = { games: [], fresh: 0, renewed: 0, upToDate: 0, unfinished: 0, empty: 0 }
  for (const game of games) {
    if (game.plies < 1) plan.empty += 1
    else if (game.result === '*') plan.unfinished += 1
    else if (!needsReview(game, known.get(game.id), preset)) plan.upToDate += 1
    else {
      plan.games.push(game)
      if (known.has(game.id)) plan.renewed += 1
      else plan.fresh += 1
    }
  }
  // Games without a date have time 0 and come last.
  plan.games.sort((a, b) => b.playedAt - a.playedAt)
  return plan
}
