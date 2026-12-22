import type { PuzzleAttempt, TrainingSession } from '@/types'
import { dayKey } from '@/utils'

export const DAY = 86_400_000

/** Exercises per local day, from puzzle attempts and training sessions. */
export function practiceDays(attempts: readonly PuzzleAttempt[], sessions: readonly TrainingSession[]): Map<string, number> {
  const days = new Map<string, number>()
  for (const time of [...attempts.map((item) => item.attemptedAt), ...sessions.map((item) => item.at)]) days.set(dayKey(time), (days.get(dayKey(time)) ?? 0) + 1)
  return days
}

/** Consecutive days with practice, counted back from today, or from yesterday while today is still open. */
export function practiceStreak(practice: Map<string, number>): number {
  let time = new Date().setHours(12, 0, 0, 0)
  if (!practice.has(dayKey(time))) time -= DAY
  let count = 0
  while (practice.has(dayKey(time))) {
    count += 1
    time -= DAY
  }
  return count
}
