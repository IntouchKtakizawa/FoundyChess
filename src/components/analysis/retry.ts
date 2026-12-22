import type { AnalysisStatus } from '@/features/analysis/session'
import { displayKind, type DisplayKind } from '@/features/analysis/display'
import { isError } from '@/features/analysis/method'
import type { MoveJudgement, ReviewedMove } from '@/types'

/** "Try it yourself": the user looks for a better move than the one played, with the answer hidden. */
export interface Trial {
  move: ReviewedMove
  /** Node of the position before the move. */
  before: number
  /** The latest attempt. `created` is false when the move was in the tree already. */
  attempt: { id: number; uci: string; san: string; created: boolean } | null
}

export type Verdict =
  | { state: 'checking' }
  /** The engine's stored first choice. */
  | { state: 'best' }
  /** The move from the game again. */
  | { state: 'same' }
  /** Judged by the live engine. `loss` is the expected score given away, 0 to 1. */
  | { state: 'sound' | 'poor'; loss: number; kind: DisplayKind }
  /** Not the stored best move, and nothing has evaluated it. That does not make it wrong. */
  | { state: 'unknown'; reason: 'off' | 'stopped' }

export const canRetry = (move: ReviewedMove) => isError(displayKind(move)) && Boolean(move.bestUci) && move.bestUci !== move.uci

/** Compares an attempt with the review first, and with the live engine only when the review has no answer. */
export function judgeAttempt({ move, attempt }: Trial, live: MoveJudgement | null, status: AnalysisStatus): Verdict | null {
  if (!attempt) return null
  if (attempt.uci === move.bestUci) return { state: 'best' }
  if (attempt.uci === move.uci) return { state: 'same' }
  // Checkmate needs no engine.
  if (attempt.san.endsWith('#')) return { state: 'sound', loss: 0, kind: 'best' }
  // The live state can still belong to another position for a moment.
  if (live && live.uci === attempt.uci && live.fenBefore === move.fenBefore) return { state: isError(live.classification) ? 'poor' : 'sound', loss: live.loss, kind: live.classification }
  if (status === 'off') return { state: 'unknown', reason: 'off' }
  if (status === 'searching' || status === 'refining') return { state: 'checking' }
  return { state: 'unknown', reason: 'stopped' }
}
