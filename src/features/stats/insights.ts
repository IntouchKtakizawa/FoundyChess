import type { PuzzleAttempt, StoredGame, StoredReview } from '@/types'
import { plural } from '@/utils'
import { byOpening, byTheme, mistakesByPhase, ownGames, PHASE_LABELS, reviewByGame } from './aggregate'

/** Below these counts a pattern is more likely to be chance, so nothing is reported. */
export const MINIMUM = { themeAttempts: 8, totalAttempts: 25, reviewedGames: 5, phaseMoves: 60, openingGames: 6 } as const

export interface Insight {
  id: string
  title: string
  detail: string
  action: { label: string; to: string }
}

const percent = (value: number) => `${Math.round(value * 100)}%`

export function weaknesses(games: readonly StoredGame[], reviews: readonly StoredReview[], attempts: readonly PuzzleAttempt[]): Insight[] {
  const found: Insight[] = []
  const rated = attempts.filter((attempt) => attempt.rated)
  if (rated.length >= MINIMUM.totalAttempts) {
    const overall = rated.filter((attempt) => attempt.solved && !attempt.usedHint).length / rated.length
    for (const row of byTheme(attempts)
      .filter((item) => item.attempts >= MINIMUM.themeAttempts && item.rate <= overall - 0.15)
      .slice(0, 2)) {
      found.push({
        id: `theme-${row.id}`,
        title: `${row.label} puzzles cost you most`,
        detail: `You solved ${row.solved} of ${row.attempts} on the first try (${percent(row.rate)}), against ${percent(overall)} across all puzzles.`,
        action: { label: `Practice ${row.label.toLowerCase()}`, to: `/puzzles?theme=${row.id}` },
      })
    }
  }

  const own = ownGames(games)
  const map = reviewByGame(reviews)
  const reviewed = own.filter((game) => map.has(game.id))
  if (reviewed.length >= MINIMUM.reviewedGames) {
    const phases = mistakesByPhase(reviewed, map)
      .filter((row) => row.moves >= MINIMUM.phaseMoves)
      .map((row) => ({ ...row, rate: (row.mistake + row.missed + row.blunder) / row.moves }))
      .sort((a, b) => b.rate - a.rate)
    const [worst, next] = phases
    if (worst && next && worst.rate >= 0.04 && worst.rate >= next.rate * 1.3) {
      found.push({
        id: `phase-${worst.phase}`,
        title: `The ${PHASE_LABELS[worst.phase].toLowerCase()} is where games turn against you`,
        detail: `${(worst.rate * 100).toFixed(1)} mistakes, missed opportunities or blunders per 100 moves there, across ${plural(reviewed.length, 'reviewed game')}. The next phase has ${(next.rate * 100).toFixed(1)}.`,
        action:
          worst.phase === 'endgame'
            ? { label: 'Train endgames', to: '/training?section=endgames' }
            : worst.phase === 'opening'
              ? { label: 'Open the explorer', to: '/openings' }
              : { label: 'Review my mistakes', to: '/training?section=mistakes' },
      })
    }
  }

  const opening = byOpening(own, map)
    .filter((row) => row.games >= MINIMUM.openingGames && row.score !== null && row.score <= 0.35)
    .sort((a, b) => a.score! - b.score!)[0]
  if (opening) {
    found.push({
      id: `opening-${opening.key}`,
      title: `${opening.label} is scoring badly`,
      detail: `${percent(opening.score!)} of the points from ${plural(opening.games, 'game')}.`,
      action: { label: 'Study openings', to: '/openings' },
    })
  }
  return found
}
