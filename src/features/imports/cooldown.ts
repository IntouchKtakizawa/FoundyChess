import { ImportError } from './http'
import type { Platform } from './accounts'

/**
 * After a rate limit, no new request to that site until the wait is over. Kept in the session, so
 * reloading the page does not get round it.
 */
const KEY = 'foundychess:cooldown'
const LONGEST = 3_600_000
const until: Partial<Record<Platform, number>> = {}
const listeners = new Set<() => void>()

function stored(): Partial<Record<Platform, number>> {
  try {
    return (JSON.parse(sessionStorage.getItem(KEY) ?? '{}') ?? {}) as Partial<Record<Platform, number>>
  } catch {
    return {}
  }
}

const endOf = (site: Platform) => Math.max(until[site] ?? 0, Number(stored()[site]) || 0)

export function noteRateLimit(site: Platform, error: unknown, now = Date.now()): void {
  if (!(error instanceof ImportError) || !error.retryAfter) return
  until[site] = Math.max(endOf(site), now + error.retryAfter * 1000)
  try {
    sessionStorage.setItem(KEY, JSON.stringify({ ...stored(), [site]: until[site] }))
  } catch {
    // Without storage the wait holds until the page is reloaded.
  }
  for (const listener of listeners) listener()
}

/** Seconds left before the site may be asked again; 0 when it may. A clock that was set back does not lock the site for long. */
export function cooldownLeft(site: Platform, now = Date.now()): number {
  const left = endOf(site) - now
  return left > 0 && left <= LONGEST ? Math.ceil(left / 1000) : 0
}

/** Called whenever a site starts to limit requests. */
export function onCooldown(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function clearCooldowns(): void {
  delete until.lichess
  delete until.chesscom
  try {
    sessionStorage.removeItem(KEY)
  } catch {
    // Nothing was stored then.
  }
  for (const listener of listeners) listener()
}
