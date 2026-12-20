import { ANALYSIS_CONFIG } from '@/features/analysis/config'
import { isSerious } from '@/features/analysis/method'
import type { ReviewedMove, StoredGame, StoredReview, TrainingSession } from '@/types'

export interface MistakeExercise {
  id: string
  game: StoredGame
  move: ReviewedMove
  /** Evaluation before the mistake, used to judge other answers. */
  scoreBefore: ReviewedMove['score']
}

/** The user's own serious errors, unsolved first, then newest games first. */
export function mistakeExercises(games: readonly StoredGame[], reviews: readonly StoredReview[], sessions: readonly TrainingSession[]): MistakeExercise[] {
  const byId = new Map(games.map((game) => [game.id, game]))
  const solved = new Set(sessions.filter((session) => session.kind === 'mistake' && session.success).map((session) => session.refId))
  const list: MistakeExercise[] = []
  for (const review of reviews) {
    const game = byId.get(review.gameId)
    if (!game?.userSide) continue
    review.moves.forEach((move, index) => {
      if (move.side !== game.userSide || !isSerious(move.classification) || !move.bestUci) return
      // After a missed mate in a won position nearly every move passes, which teaches nothing.
      if (move.classification === 'missed' && move.loss < ANALYSIS_CONFIG.missed.minLoss) return
      list.push({ id: `${game.id}:${move.ply}`, game, move, scoreBefore: review.moves[index - 1]?.score ?? review.startScore })
    })
  }
  return list.sort((a, b) => Number(solved.has(a.id)) - Number(solved.has(b.id)) || b.game.playedAt - a.game.playedAt || a.move.ply - b.move.ply)
}
