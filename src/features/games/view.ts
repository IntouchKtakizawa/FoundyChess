import { userResult } from '@/features/chess/library'
import type { GameSource, Side, Speed, StoredGame } from '@/types'
import { dayKey } from '@/utils'

export const moveCount = (game: StoredGame): number => Math.ceil(game.plies / 2)

export const userRating = (game: StoredGame): number | null =>
  (game.userSide === 'w' ? game.whiteRating : game.userSide === 'b' ? game.blackRating : undefined) ?? null

/** The other player, with rating. Null when nobody was identified as the account owner. */
export function opponentOf(game: StoredGame): { name: string; rating: number | null } | null {
  if (!game.userSide) return null
  const white = game.userSide === 'b'
  return { name: white ? game.white : game.black, rating: (white ? game.whiteRating : game.blackRating) ?? null }
}

const DAY = 86_400_000
const longDate = new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })

/** Heading for the day a game was played. Unknown dates (0) have their own group. */
export function dayHeading(time: number, now: number = Date.now()): string {
  if (!Number.isFinite(time) || time === 0) return 'Unknown date'
  const key = dayKey(time)
  if (key === dayKey(now)) return 'Today'
  if (key === dayKey(now - DAY)) return 'Yesterday'
  return longDate.format(time)
}

export interface DayGroup<T> {
  heading: string
  items: T[]
}

/** Groups a list that is already sorted by date, keeping the order. */
export function groupByDay<T extends { playedAt: number }>(items: readonly T[], now?: number): DayGroup<T>[] {
  const groups: DayGroup<T>[] = []
  for (const item of items) {
    const heading = dayHeading(item.playedAt, now)
    const last = groups.at(-1)
    if (last?.heading === heading) last.items.push(item)
    else groups.push({ heading, items: [item] })
  }
  return groups
}

export type GameSort = 'newest' | 'oldest' | 'accuracy' | 'moves'

export const SORT_LABELS: Record<GameSort, string> = {
  newest: 'Newest first',
  oldest: 'Oldest first',
  accuracy: 'Highest accuracy',
  moves: 'Most moves',
}

export interface PlayerSummary {
  /** The name the account owner played under most often, or null if no game identifies them. */
  name: string | null
  /** The platform most of those games came from. */
  source: GameSource | null
  /** Per time control: the latest rating seen and its change since the first game in the list. */
  ratings: { source: GameSource; speed: Speed; rating: number; change: number; games: number }[]
}

/** What the games themselves say about the account owner. Nothing here is typed in by hand. */
export function summarisePlayer(games: readonly StoredGame[]): PlayerSummary {
  const own = games.filter((game) => game.userSide !== null)
  const names = new Map<string, number>()
  const sources = new Map<GameSource, number>()
  for (const game of own) {
    const name = game.userSide === 'w' ? game.white : game.black
    names.set(name, (names.get(name) ?? 0) + 1)
    sources.set(game.source, (sources.get(game.source) ?? 0) + 1)
  }
  const top = <K>(map: Map<K, number>): K | null => [...map].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null
  // Each site has its own rating scale, so ratings are never mixed across sites.
  const byPool = new Map<string, StoredGame[]>()
  for (const game of own) {
    const key = `${game.source}:${game.speed}`
    if ((game.source === 'lichess' || game.source === 'chesscom') && userRating(game) !== null) byPool.set(key, [...(byPool.get(key) ?? []), game])
  }
  const ratings = [...byPool.values()]
    .map((list) => {
      const sorted = [...list].sort((a, b) => a.playedAt - b.playedAt)
      const first = userRating(sorted[0]!)!
      const last = userRating(sorted.at(-1)!)!
      return { source: sorted[0]!.source, speed: sorted[0]!.speed, rating: last, change: last - first, games: sorted.length }
    })
    .sort((a, b) => b.games - a.games)
  return { name: top(names), source: top(sources), ratings }
}

/** Results of the newest finished games, oldest first, for the colour strip. */
export function recentResults(games: readonly StoredGame[], count = 20): ('win' | 'draw' | 'loss')[] {
  return [...games]
    .sort((a, b) => b.playedAt - a.playedAt)
    .flatMap((game) => userResult(game) ?? [])
    .slice(0, count)
    .reverse()
}

export type SideFilter = Side | ''

/** Turns two date inputs ("2026-03-09", or empty) into a time range in local time. The last day counts in full. */
export function dayRange(from: string, to: string): { since?: number; until?: number } {
  const at = (day: string, end: boolean) => {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day)
    if (!match) return undefined
    const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
    if (end) date.setHours(23, 59, 59, 999)
    return date.getTime()
  }
  const since = at(from, false)
  const until = at(to, true)
  return { ...(since === undefined ? {} : { since }), ...(until === undefined ? {} : { until }) }
}
