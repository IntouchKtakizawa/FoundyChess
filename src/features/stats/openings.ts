import { openingSummary, phaseAccuracy } from '@/features/analysis/summary'
import { expectedFor } from '@/features/engine/score'
import { opponentOf, userRating } from '@/features/games/view'
import type { Side, StoredGame, StoredReview } from '@/types'
import { openingFamily, results, userAccuracy, type Results } from './aggregate'

export const OPENING_RULES = {
  /** Default number of games before an average is shown. The reader can change it. */
  minGames: 3,
  /** Games needed before an opening is called strongest or needing work, whatever the reader chose. */
  minVerdict: 5,
  /** Recent form is the score of this many games against all earlier ones, of which there must be as many. */
  recent: 5,
} as const

/** A mean with the number of games behind it, so the page can hold it back when they are too few. */
export interface Mean {
  value: number | null
  games: number
}

export interface Form {
  recent: number
  earlier: number
  change: number
}

export interface OpeningStats extends Results {
  key: string
  name: string
  side: Side
  /** ECO code of the newest game. */
  eco: string
  /** Newest first, unfinished games included. The results count finished games only. */
  list: StoredGame[]
  /** Opponent's rating minus the player's, game by game. Both come from the same rating pool. */
  ratingGap: Mean
  accuracy: Mean
  openingAccuracy: Mean
  /** Expected score (0 to 1) after the last move of the opening phase. */
  afterOpening: Mean
  /** Half-moves that stayed in named theory. */
  theory: Mean
  form: Form | null
  /** Null when no game has a date. */
  lastPlayed: number | null
}

export interface OpeningRow extends OpeningStats {
  variations: OpeningStats[]
}

const mean = (values: readonly (number | null | undefined)[]): Mean => {
  const known = values.filter((value): value is number => value !== null && value !== undefined)
  return { value: known.length ? known.reduce((a, b) => a + b, 0) / known.length : null, games: known.length }
}

/** Score in the last five finished games against the score before them. Undated games have no place in it. */
export function recentForm(games: readonly StoredGame[]): Form | null {
  const dated = games.filter((game) => game.playedAt > 0 && results([game]).games).sort((a, b) => b.playedAt - a.playedAt)
  if (dated.length < OPENING_RULES.recent * 2) return null
  const recent = results(dated.slice(0, OPENING_RULES.recent)).score!
  const earlier = results(dated.slice(OPENING_RULES.recent)).score!
  return { recent, earlier, change: recent - earlier }
}

function stats(key: string, name: string, games: readonly StoredGame[], reviews: Map<string, StoredReview>): OpeningStats {
  const list = [...games].sort((a, b) => b.playedAt - a.playedAt)
  const side = list[0]!.userSide!
  const reviewed = list.flatMap((game) => reviews.get(game.id) ?? [])
  const summaries = reviewed.filter((review) => review.moves.length).map(openingSummary)
  return {
    key,
    name,
    side,
    eco: list[0]!.opening!.eco,
    list,
    ...results(list),
    ratingGap: mean(
      list.map((game) => {
        const [own, other] = [userRating(game), opponentOf(game)?.rating ?? null]
        return own === null || other === null ? null : other - own
      }),
    ),
    accuracy: mean(list.map((game) => userAccuracy(game, reviews.get(game.id)))),
    openingAccuracy: mean(reviewed.map((review) => phaseAccuracy(review, side).opening)),
    afterOpening: mean(summaries.map(({ last }) => last && expectedFor(last.score, side))),
    theory: mean(summaries.map((summary) => summary.theoryPlies)),
    form: recentForm(list),
    lastPlayed: list[0]!.playedAt > 0 ? list[0]!.playedAt : null,
  }
}

/** The first part of the name after the family: "Sicilian Defense: Najdorf Variation, English Attack" gives "Najdorf Variation". */
export function openingVariation(name: string): string {
  const rest = name.slice(openingFamily(name).length).replace(/^\s*[:,]\s*/, '')
  return rest.split(',')[0]!.trim() || 'No named variation'
}

function group<T>(items: readonly T[], keyOf: (item: T) => string): Map<string, T[]> {
  const out = new Map<string, T[]>()
  for (const item of items) {
    const key = keyOf(item)
    const known = out.get(key)
    if (known) known.push(item)
    else out.set(key, [item])
  }
  return out
}

/** One row per opening family and side, each with its variations. Games without a known side or opening are left out. */
export function openingRows(games: readonly StoredGame[], reviews: Map<string, StoredReview>): OpeningRow[] {
  const named = games.filter((game) => game.userSide && game.opening)
  return [...group(named, (game) => `${game.userSide}|${openingFamily(game.opening!.name)}`)]
    .map(([key, list]) => ({
      ...stats(key, key.slice(2), list, reviews),
      variations: [...group(list, (game) => openingVariation(game.opening!.name))]
        .map(([name, some]) => stats(`${key}|${name}`, name, some, reviews))
        .sort((a, b) => b.list.length - a.list.length || a.name.localeCompare(b.name)),
    }))
    .sort((a, b) => b.list.length - a.list.length || a.name.localeCompare(b.name))
}

export type OpeningSort = 'name' | 'games' | 'score' | 'rating' | 'accuracy' | 'openingAccuracy' | 'after' | 'theory' | 'form' | 'last'

/** A mean only counts when enough games are behind it. */
export const enough = (value: Mean, min: number): number | null => (value.games >= min ? value.value : null)

export function sortValue(row: OpeningStats, by: OpeningSort, min: number): number | string | null {
  switch (by) {
    case 'name':
      return row.name
    case 'games':
      return row.list.length
    case 'score':
      return row.games >= min ? row.score : null
    case 'rating':
      return enough(row.ratingGap, min)
    case 'accuracy':
      return enough(row.accuracy, min)
    case 'openingAccuracy':
      return enough(row.openingAccuracy, min)
    case 'after':
      return enough(row.afterOpening, min)
    case 'theory':
      return enough(row.theory, min)
    case 'form':
      return row.form?.change ?? null
    case 'last':
      return row.lastPlayed
  }
}

/** Rows without a value stay at the end in both directions. */
export function sortOpenings<T extends OpeningStats>(rows: readonly T[], by: OpeningSort, descending: boolean, min: number): T[] {
  return [...rows].sort((a, b) => {
    const [x, y] = [sortValue(a, by, min), sortValue(b, by, min)]
    if (x === null || y === null) return x === y ? b.list.length - a.list.length : x === null ? 1 : -1
    const order = typeof x === 'string' ? x.localeCompare(y as string) : x - (y as number)
    return (descending ? -order : order) || b.list.length - a.list.length || a.name.localeCompare(b.name)
  })
}

/** The best and the worst score, when one is above and the other below half, each over enough games. */
export function openingVerdict(rows: readonly OpeningRow[], min: number): { strongest: OpeningRow | null; weakest: OpeningRow | null } {
  const known = rows.filter((row) => row.games >= Math.max(min, OPENING_RULES.minVerdict))
  const best = sortOpenings(known, 'score', true, 0)[0]
  const worst = sortOpenings(known, 'score', false, 0)[0]
  return { strongest: best && best.score! > 0.5 ? best : null, weakest: worst && worst.score! < 0.5 ? worst : null }
}
