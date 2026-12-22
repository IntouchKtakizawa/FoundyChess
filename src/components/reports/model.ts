import { SPEED_LABELS } from '@/features/chess/library'
import { recentResults } from '@/features/games/view'
import { puzzleProgress } from '@/features/puzzles/level'
import {
  accuracyTrend,
  ALL_GAMES,
  byOpening,
  bySpeed,
  byTheme,
  classCounts,
  importedRatings,
  inRange,
  mistakesByPhase,
  ownGames,
  results,
  reviewByGame,
  type StatsFilter,
} from '@/features/stats/aggregate'
import { activity, bySide, conversion, ratingSeries } from '@/features/stats/reports'
import { OPENING_RULES } from '@/features/stats/openings'
import type { MoveClass, PuzzleAttempt, StoredGame, StoredReview } from '@/types'

export const TABS = [
  { value: 'overview', label: 'Overview' },
  { value: 'progress', label: 'Progress' },
  { value: 'opponents', label: 'Opponents' },
  { value: 'blunders', label: 'Blunders' },
  { value: 'tactics', label: 'Tactics' },
  { value: 'conversion', label: 'Conversion' },
  { value: 'time', label: 'Time management' },
  { value: 'openings', label: 'Openings' },
  { value: 'compare', label: 'Compare games' },
] as const
export type TabId = (typeof TABS)[number]['value']

export const CLASS_ORDER: MoveClass[] = ['brilliant', 'great', 'best', 'excellent', 'good', 'book', 'inaccuracy', 'mistake', 'missed', 'blunder']

export const percent = (value: number | null) => (value === null ? '–' : `${Math.round(value * 100)}%`)

export function buildReport(
  games: readonly StoredGame[],
  reviews: readonly StoredReview[],
  attempts: readonly PuzzleAttempt[],
  filter: StatsFilter = ALL_GAMES,
) {
  const { from, to = null, speed } = filter
  const own = ownGames(games, filter)
  const map = reviewByGame(reviews)
  const tries = attempts.filter((attempt) => inRange(attempt.attemptedAt, from, to)).sort((a, b) => a.attemptedAt - b.attemptedAt)
  const rated = tries.filter((attempt) => attempt.rated)
  const trend = accuracyTrend(own, map)
  return {
    own,
    map,
    /** Games that could be in view: all in which your side is known. */
    total: games.filter((game) => game.userSide !== null).length,
    unassigned: games.filter((game) => game.userSide === null).length,
    overall: results(own),
    reviewed: own.filter((game) => map.has(game.id)).length,
    trend,
    accuracy: trend.length ? trend.reduce((sum, point) => sum + point.accuracy, 0) / trend.length : null,
    openings: byOpening(own, map),
    speeds: bySpeed(own, map, SPEED_LABELS),
    phases: mistakesByPhase(own, map).filter((row) => row.moves > 0),
    classes: classCounts(own, map),
    themes: byTheme(tries),
    puzzles: rated.map((attempt, index) => ({ index: index + 1, level: attempt.levelAfter, at: attempt.attemptedAt, rating: attempt.puzzleRating })),
    solved: rated.filter((attempt) => attempt.solved && !attempt.usedHint).length,
    level: puzzleProgress(attempts).level,
    ratings: importedRatings(own),
    series: ratingSeries(own, speed),
    sides: bySide(own, map),
    // The calendar has its own 18 weeks, so only the other filters apply to it.
    weeks: activity(ownGames(games, { ...filter, from: null }), 18, to ?? Date.now()),
    strip: recentResults(own),
    conversion: conversion(own, map),
  }
}

export type Data = ReturnType<typeof buildReport>

export interface Insight {
  id: string
  tone: 'pos' | 'neg' | 'neutral'
  title: string
  body: string
}

/** Smallest samples behind a statement. Below them a pattern is more likely to be chance, so nothing is said. */
export const INSIGHT_MINIMUM = { sideGames: 10, openingGames: OPENING_RULES.minVerdict, phaseMoves: 60, winningGames: 8, themeAttempts: 8 } as const

/**
 * Plain statements that restate numbers already on the page. Each one needs a minimum sample
 * and says how many games it rests on, so a tiny sample never reads as a finding.
 */
export function insightsFor(data: Data): Insight[] {
  const out: Insight[] = []
  const [white, black] = [data.sides.find((row) => row.side === 'w'), data.sides.find((row) => row.side === 'b')]
  if (white && black && white.games >= INSIGHT_MINIMUM.sideGames && black.games >= INSIGHT_MINIMUM.sideGames && white.score !== null && black.score !== null) {
    const gap = Math.round(Math.abs(white.score - black.score) * 100)
    if (gap >= 8) {
      const better = white.score > black.score ? 'White' : 'Black'
      const worse = better === 'White' ? 'Black' : 'White'
      out.push({ id: 'sides', tone: 'neutral', title: `Better results with ${better}`, body: `You score ${gap} points more with ${better} than with ${worse}, over ${white.games + black.games} finished games.` })
    }
  }
  const openings = data.openings.filter((row) => row.games >= INSIGHT_MINIMUM.openingGames && row.score !== null)
  const best = [...openings].sort((a, b) => b.score! - a.score! || b.games - a.games)[0]
  const worst = [...openings].sort((a, b) => a.score! - b.score! || b.games - a.games)[0]
  if (best && best.score! >= 0.55) out.push({ id: 'best-opening', tone: 'pos', title: `${best.label} scores best`, body: `${Math.round(best.score! * 100)}% of the points in ${best.games} games.` })
  if (worst && worst !== best && worst.score! <= 0.4) out.push({ id: 'worst-opening', tone: 'neg', title: `${worst.label} scores worst`, body: `${Math.round(worst.score! * 100)}% of the points in ${worst.games} games. Worth a look in Opening trainer.` })
  const serious = (row: Data['phases'][number]) => ((row.blunder + row.missed + row.mistake) / row.moves) * 100
  const [phase, next] = data.phases.filter((row) => row.moves >= INSIGHT_MINIMUM.phaseMoves).sort((a, b) => serious(b) - serious(a))
  // One measured phase, or two that are close, is no pattern.
  if (phase && next && serious(phase) > 0 && serious(phase) >= serious(next) * 1.2) {
    const rate = serious(phase)
    out.push({ id: 'phase', tone: 'neg', title: `Serious errors are most frequent in the ${phase.phase}`, body: `${rate.toFixed(1)} mistakes, missed chances and blunders per 100 moves there, from ${phase.moves.toLocaleString('en')} reviewed moves. Next is the ${next.phase} with ${serious(next).toFixed(1)}.` })
  }
  const { winning } = data.conversion
  if (winning.games >= INSIGHT_MINIMUM.winningGames) {
    const rate = winning.won / winning.games
    out.push({
      id: 'conversion',
      tone: rate >= 0.7 ? 'pos' : 'neg',
      title: rate >= 0.7 ? 'You close out won positions' : 'Won positions slip away',
      body: `${winning.won} of ${winning.games} games you stood clearly better in were won.`,
    })
  }
  const weak = data.themes.find((row) => row.attempts >= INSIGHT_MINIMUM.themeAttempts)
  if (weak && weak.rate < 0.6) out.push({ id: 'theme', tone: 'neg', title: `Weakest puzzle theme: ${weak.label}`, body: `${Math.round(weak.rate * 100)}% solved on the first try across ${weak.attempts} puzzles.` })
  return out.slice(0, 4)
}
