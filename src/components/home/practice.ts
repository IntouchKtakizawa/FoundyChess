import { dayKey } from '@/utils'

export const DAY = 86_400_000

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
