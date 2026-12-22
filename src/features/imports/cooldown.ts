import { ImportError } from './http'
import type { Platform } from './accounts'

/** After a rate limit, no new request to that site until the wait is over. Kept in memory for this visit. */
const until: Partial<Record<Platform, number>> = {}

export function noteRateLimit(site: Platform, error: unknown, now = Date.now()): void {
  if (error instanceof ImportError && error.retryAfter) until[site] = Math.max(until[site] ?? 0, now + error.retryAfter * 1000)
}

/** Seconds left before the site may be asked again; 0 when it may. */
export const cooldownLeft = (site: Platform, now = Date.now()): number => Math.max(0, Math.ceil(((until[site] ?? 0) - now) / 1000))

export function clearCooldowns(): void {
  delete until.lichess
  delete until.chesscom
}
