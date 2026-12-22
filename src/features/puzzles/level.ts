import type { PuzzleAttempt } from '@/types'
import { clamp, dayKey } from '@/utils'

/**
 * Puzzle level: a plain Elo update against the rating of each puzzle. It is a
 * FoundyChess practice number and not an official or comparable chess rating.
 */
export const START_LEVEL = 1000
const FAST_ATTEMPTS = 20

export function nextLevel(level: number, puzzleRating: number, outcome: { solved: boolean; usedHint: boolean }, ratedBefore: number): number {
  const expected = 1 / (1 + 10 ** ((puzzleRating - level) / 400))
  const score = outcome.solved ? (outcome.usedHint ? 0.5 : 1) : 0
  const k = ratedBefore < FAST_ATTEMPTS ? 40 : 20
  let change = k * (score - expected)
  // Solving with a hint never costs points, even when the puzzle was easy.
  if (outcome.solved) change = Math.max(0, change)
  return Math.round(clamp(level + change, 200, 3200))
}

const byTime = (a: PuzzleAttempt, b: PuzzleAttempt) => a.attemptedAt - b.attemptedAt

export interface PuzzleProgress {
  level: number
  rated: number
  solved: number
  /** Consecutive first attempts solved without a hint. */
  streak: number
  bestStreak: number
  /** Consecutive days with a solved daily puzzle. */
  dailyStreak: number
  seen: Set<string>
}

export function puzzleProgress(attempts: readonly PuzzleAttempt[], now = Date.now()): PuzzleProgress {
  const sorted = [...attempts].sort(byTime)
  const rated = sorted.filter((attempt) => attempt.rated)
  let streak = 0
  let bestStreak = 0
  for (const attempt of rated) {
    streak = attempt.solved && !attempt.usedHint ? streak + 1 : 0
    bestStreak = Math.max(bestStreak, streak)
  }
  const days = new Set(sorted.filter((attempt) => attempt.mode === 'daily' && attempt.solved).map((attempt) => dayKey(attempt.attemptedAt)))
  const cursor = new Date(now)
  // Today's puzzle may still be open, which does not break the streak yet.
  if (!days.has(dayKey(cursor.getTime()))) cursor.setDate(cursor.getDate() - 1)
  let dailyStreak = 0
  while (days.has(dayKey(cursor.getTime()))) {
    dailyStreak += 1
    cursor.setDate(cursor.getDate() - 1)
  }
  return {
    level: rated.at(-1)?.levelAfter ?? START_LEVEL,
    rated: rated.length,
    solved: rated.filter((attempt) => attempt.solved && !attempt.usedHint).length,
    streak,
    bestStreak,
    dailyStreak,
    seen: new Set(sorted.map((attempt) => attempt.puzzleId)),
  }
}

/** Failed puzzles that have not been solved since, newest first. */
export function puzzlesToRetry(attempts: readonly PuzzleAttempt[]): PuzzleAttempt[] {
  const latest = new Map<string, PuzzleAttempt>()
  for (const attempt of [...attempts].sort(byTime)) latest.set(attempt.puzzleId, attempt)
  return [...latest.values()].filter((attempt) => !attempt.solved).sort((a, b) => b.attemptedAt - a.attemptedAt)
}
