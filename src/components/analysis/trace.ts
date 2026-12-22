import { phaseOf, type Phase } from '@/features/stats/aggregate'
import type { ReviewedMove, Score } from '@/types'

/** Runs of neighbouring positions that have an evaluation. A position without one makes a gap, never a guessed point. */
export function traceRuns(scores: readonly (Score | null | undefined)[]): { from: number; to: number }[] {
  const runs: { from: number; to: number }[] = []
  scores.forEach((score, index) => {
    if (!score) return
    const last = runs.at(-1)
    if (last?.to === index - 1) last.to = index
    else runs.push({ from: index, to: index })
  })
  return runs
}

/** Where each phase begins, as an index into the moves. Uses the real move number, also in games from a set-up position. */
export function phaseStarts(moves: readonly Pick<ReviewedMove, 'fenBefore'>[]): { phase: Phase; index: number }[] {
  const out: { phase: Phase; index: number }[] = []
  moves.forEach(({ fenBefore }, index) => {
    const [, side, , , , full] = fenBefore.split(' ')
    const phase = phaseOf(fenBefore, ((Number(full) || 1) - 1) * 2 + (side === 'b' ? 2 : 1))
    if (out.at(-1)?.phase !== phase) out.push({ phase, index })
  })
  return out
}
