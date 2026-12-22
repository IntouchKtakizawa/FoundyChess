import { userResult } from '@/features/chess/library'
import { opponentOf, userRating } from '@/features/games/view'
import type { GameSource, Speed, StoredGame, StoredReview } from '@/types'
import { ratingGap, results, userAccuracy, type Results } from './aggregate'
import { mean } from './numbers'

/** Smallest samples behind each figure. Below them the figure is not shown. */
export const OPPONENT_MINIMUM = {
  /** Finished games with both ratings, in all and within one band. */
  games: 10,
  bandGames: 5,
  /** Reviewed games for an average accuracy within one band. */
  bandReviews: 3,
  /** Games against the same player before the player is listed. */
  meetings: 2,
} as const

export type BandId = 'lower200' | 'lower100' | 'even' | 'higher100' | 'higher200'

/** Rating of the opponent against yours, in whole points. */
export const BANDS: readonly { id: BandId; label: string; from: number; to: number }[] = [
  { id: 'lower200', label: '200+ lower', from: -Infinity, to: -200 },
  { id: 'lower100', label: '100 to 199 lower', from: -199, to: -100 },
  { id: 'even', label: 'Within 99', from: -99, to: 99 },
  { id: 'higher100', label: '100 to 199 higher', from: 100, to: 199 },
  { id: 'higher200', label: '200+ higher', from: 200, to: Infinity },
]

export const bandOf = (gap: number): BandId => BANDS.find((band) => gap >= band.from && gap <= band.to)!.id

/** Expected score in the Elo model for a player whose opponent is rated `gap` points higher. */
export const eloExpected = (gap: number): number => 1 / (1 + 10 ** (gap / 400))

export interface StrengthRow extends Results {
  /** Mean of the expected score of each game, over the same games as the actual score. */
  expected: number | null
  /** Points scored minus points expected, summed over the games. */
  surplus: number | null
  /** Mean of opponent minus own rating. */
  gap: number | null
  accuracy: number | null
  reviewed: number
}

export interface BandRow extends StrengthRow {
  id: BandId
  label: string
}

/** Only finished games with both ratings count, so the actual and the expected score rest on the same games. */
const comparable = (games: readonly StoredGame[]) => games.filter((game) => ratingGap(game) !== null && userResult(game) !== null)

function strengthRow(games: readonly StoredGame[], reviews: Map<string, StoredReview>): StrengthRow {
  const gaps = games.map((game) => ratingGap(game)!)
  const accuracies = games.map((game) => userAccuracy(game, reviews.get(game.id))).filter((value): value is number => value !== null)
  const record = results(games)
  const expected = mean(gaps.map(eloExpected))
  return {
    ...record,
    expected,
    surplus: expected === null || record.score === null ? null : (record.score - expected) * record.games,
    gap: mean(gaps),
    accuracy: mean(accuracies),
    reviewed: accuracies.length,
  }
}

/** Results by rating difference. Ratings are compared inside one game only, so games of different sites can be counted together. */
export function byStrength(games: readonly StoredGame[], reviews: Map<string, StoredReview>): { total: StrengthRow; bands: BandRow[]; unrated: number } {
  const counted = comparable(games)
  return {
    total: strengthRow(counted, reviews),
    bands: BANDS.map((band) => ({
      id: band.id,
      label: band.label,
      ...strengthRow(
        counted.filter((game) => bandOf(ratingGap(game)!) === band.id),
        reviews,
      ),
    })),
    unrated: games.filter((game) => userResult(game) !== null).length - counted.length,
  }
}

export interface PoolOpponents {
  source: 'lichess' | 'chesscom'
  speed: Speed
  games: number
  opponent: number
  own: number
  highest: number
}

/** Average ratings inside each pool (one site, one time control). Pools are never averaged together, and PGN ratings name no pool. */
export function opponentPools(games: readonly StoredGame[]): PoolOpponents[] {
  const pools = new Map<string, { source: 'lichess' | 'chesscom'; speed: Speed; opponents: number[]; own: number[] }>()
  for (const game of games) {
    const own = userRating(game)
    const opponent = opponentOf(game)?.rating
    if ((game.source !== 'lichess' && game.source !== 'chesscom') || !own || !opponent) continue
    const key = `${game.source}|${game.speed}`
    const pool = pools.get(key) ?? { source: game.source, speed: game.speed, opponents: [], own: [] }
    pool.opponents.push(opponent)
    pool.own.push(own)
    pools.set(key, pool)
  }
  return [...pools.values()]
    .map(({ source, speed, opponents, own }) => ({ source, speed, games: own.length, opponent: mean(opponents)!, own: mean(own)!, highest: Math.max(...opponents) }))
    .sort((a, b) => b.games - a.games)
}

export interface Surprise {
  game: StoredGame
  opponent: string
  own: number
  rating: number
  gap: number
}

const surprise = (game: StoredGame): Surprise => ({ game, opponent: opponentOf(game)!.name, own: userRating(game)!, rating: opponentOf(game)!.rating!, gap: ratingGap(game)! })

/** Wins over the most higher-rated opponents and losses to the most lower-rated ones, by the difference inside the game. */
export function surprises(games: readonly StoredGame[], count = 3): { wins: Surprise[]; losses: Surprise[] } {
  const counted = comparable(games)
  const newest = (a: Surprise, b: Surprise) => b.game.playedAt - a.game.playedAt
  return {
    wins: counted
      .filter((game) => userResult(game) === 'win' && ratingGap(game)! > 0)
      .map(surprise)
      .sort((a, b) => b.gap - a.gap || newest(a, b))
      .slice(0, count),
    losses: counted
      .filter((game) => userResult(game) === 'loss' && ratingGap(game)! < 0)
      .map(surprise)
      .sort((a, b) => a.gap - b.gap || newest(a, b))
      .slice(0, count),
  }
}

export interface OpponentRow extends Results {
  key: string
  name: string
  source: GameSource
  /** Newest game against this player. */
  last: number
}

/** Names that stand for "unknown" in PGN files. */
const NAMELESS = new Set(['', '?', 'white', 'black', 'anonymous', 'unknown', 'n.n.', 'nn'])

/** Players met more than once. The same name on two sites may be two people, so sites are kept apart. Games against the computer are not counted. */
export function frequentOpponents(games: readonly StoredGame[]): OpponentRow[] {
  const met = new Map<string, StoredGame[]>()
  for (const game of games) {
    const name = opponentOf(game)?.name.trim().toLowerCase()
    if (name === undefined || NAMELESS.has(name) || game.source === 'computer' || !userResult(game)) continue
    const key = `${game.source}|${name}`
    met.set(key, [...(met.get(key) ?? []), game])
  }
  return [...met]
    .filter(([, list]) => list.length >= OPPONENT_MINIMUM.meetings)
    .map(([key, list]) => {
      const latest = list.reduce((a, b) => (b.playedAt > a.playedAt ? b : a))
      return { key, name: opponentOf(latest)!.name, source: latest.source, last: latest.playedAt, ...results(list) }
    })
    .sort((a, b) => b.games - a.games || b.last - a.last)
}
