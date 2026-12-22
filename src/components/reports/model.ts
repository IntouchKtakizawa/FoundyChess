import { BookOpen, ChartNoAxesCombined, Clock, Crown, Flame, Puzzle, Scale } from 'lucide-react'
import { SPEED_LABELS } from '@/features/chess/library'
import { recentResults } from '@/features/games/view'
import { puzzleProgress } from '@/features/puzzles/level'
import {
  accuracyTrend,
  byOpening,
  bySpeed,
  byTheme,
  classCounts,
  importedRatings,
  mistakesByPhase,
  ownGames,
  results,
  reviewByGame,
  type StatsFilter,
} from '@/features/stats/aggregate'
import { activity, bySide, conversion, ratingSeries } from '@/features/stats/reports'
import type { MoveClass, PuzzleAttempt, StoredGame, StoredReview } from '@/types'

export const RANGES = [
  { value: 30, label: '30 days' },
  { value: 90, label: '90 days' },
  { value: 365, label: '1 year' },
  { value: 0, label: 'All time' },
]

export const TABS = [
  { value: 'overview', label: 'Overview', icon: ChartNoAxesCombined },
  { value: 'blunders', label: 'Blunders', icon: Flame },
  { value: 'tactics', label: 'Tactics', icon: Puzzle },
  { value: 'conversion', label: 'Conversion', icon: Crown },
  { value: 'time', label: 'Time management', icon: Clock },
  { value: 'openings', label: 'Openings', icon: BookOpen },
  { value: 'compare', label: 'Compare games', icon: Scale },
] as const
export type TabId = (typeof TABS)[number]['value']

export const CLASS_ORDER: MoveClass[] = ['brilliant', 'great', 'best', 'excellent', 'good', 'inaccuracy', 'mistake', 'missed', 'blunder']

export const percent = (value: number | null) => (value === null ? '–' : `${Math.round(value * 100)}%`)

export function buildReport(
  games: readonly StoredGame[],
  reviews: readonly StoredReview[],
  attempts: readonly PuzzleAttempt[],
  days: number,
  speed: StatsFilter['speed'],
  source: StatsFilter['source'],
) {
  const from = days ? Date.now() - days * 86_400_000 : null
  const own = ownGames(games, { from, speed, source })
  const map = reviewByGame(reviews)
  const tries = attempts.filter((attempt) => from === null || attempt.attemptedAt >= from).sort((a, b) => a.attemptedAt - b.attemptedAt)
  const rated = tries.filter((attempt) => attempt.rated)
  const trend = accuracyTrend(own, map)
  return {
    own,
    map,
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
    solved: rated.filter((attempt) => attempt.solved).length,
    level: puzzleProgress(attempts).level,
    ratings: importedRatings(own),
    series: ratingSeries(own, speed),
    sides: bySide(own, map),
    weeks: activity(own),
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

/**
 * Plain statements that restate numbers already on the page. Each one needs a minimum sample
 * and says how many games it rests on, so a tiny sample never reads as a finding.
 */
export function insightsFor(data: Data): Insight[] {
  const out: Insight[] = []
  const [white, black] = [data.sides.find((row) => row.side === 'w'), data.sides.find((row) => row.side === 'b')]
  if (white && black && white.games >= 5 && black.games >= 5 && white.score !== null && black.score !== null) {
    const gap = Math.round(Math.abs(white.score - black.score) * 100)
    if (gap >= 8) {
      const better = white.score > black.score ? 'White' : 'Black'
      const worse = better === 'White' ? 'Black' : 'White'
      out.push({ id: 'sides', tone: 'neutral', title: `Stronger with ${better}`, body: `You score ${gap} points more with ${better} than with ${worse}, over ${white.games + black.games} finished games.` })
    }
  }
  const openings = data.openings.filter((row) => row.games >= 3 && row.score !== null)
  const best = [...openings].sort((a, b) => b.score! - a.score! || b.games - a.games)[0]
  const worst = [...openings].sort((a, b) => a.score! - b.score! || b.games - a.games)[0]
  if (best && best.score! >= 0.55) out.push({ id: 'best-opening', tone: 'pos', title: `${best.label} works for you`, body: `${Math.round(best.score! * 100)}% of the points in ${best.games} games.` })
  if (worst && worst !== best && worst.score! <= 0.4) out.push({ id: 'worst-opening', tone: 'neg', title: `${worst.label} costs you points`, body: `${Math.round(worst.score! * 100)}% of the points in ${worst.games} games. Worth a look in Opening trainer.` })
  const phase = [...data.phases].filter((row) => row.moves >= 20).sort((a, b) => (b.blunder + b.mistake) / b.moves - (a.blunder + a.mistake) / a.moves)[0]
  if (phase && phase.blunder + phase.mistake > 0) {
    const rate = ((phase.blunder + phase.mistake) / phase.moves) * 100
    out.push({ id: 'phase', tone: 'neg', title: `Most errors come in the ${phase.phase}`, body: `${rate.toFixed(1)} mistakes and blunders per 100 moves there, from ${phase.moves} reviewed moves.` })
  }
  const { winning } = data.conversion
  if (winning.games >= 4) {
    const rate = winning.won / winning.games
    out.push({
      id: 'conversion',
      tone: rate >= 0.7 ? 'pos' : 'neg',
      title: rate >= 0.7 ? 'You close out won positions' : 'Won positions slip away',
      body: `${winning.won} of ${winning.games} games you stood clearly better in were won.`,
    })
  }
  const weak = data.themes.find((row) => row.attempts >= 4)
  if (weak && weak.rate < 0.6) out.push({ id: 'theme', tone: 'neg', title: `Weakest puzzle theme: ${weak.label}`, body: `${Math.round(weak.rate * 100)}% solved on the first try across ${weak.attempts} puzzles.` })
  return out.slice(0, 4)
}
