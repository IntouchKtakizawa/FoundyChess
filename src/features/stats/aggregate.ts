import { displayKind } from '@/features/analysis/display'
import { isError } from '@/features/analysis/method'
import { userResult } from '@/features/chess/library'
import { PIECE_VALUES } from '@/features/chess/position'
import { PUZZLE_THEMES } from '@/features/puzzles/data'
import type { GameSource, MoveClass, PuzzleAttempt, ReviewedMove, Side, Speed, StoredGame, StoredReview } from '@/types'

/** The opponent's rating against the user's own in the same game: 100 or more below, within 99, or 100 or more above. */
export type OpponentStrength = 'lower' | 'similar' | 'higher'

export interface StatsFilter {
  /** Start of the range, or null for all time. */
  from: number | null
  /** End of the range, inclusive. */
  to?: number | null
  speed: Speed | 'all'
  source: GameSource | 'all'
  side?: Side | 'all'
  /** Only games known to be rated. Games that do not say are left out as well. */
  rated?: boolean
  strength?: OpponentStrength | 'all'
}

export const ALL_GAMES: StatsFilter = { from: null, speed: 'all', source: 'all' }

/** Opponent's rating minus the user's own, both read from the same game. Null unless both are stored. */
export function ratingGap(game: StoredGame): number | null {
  if (!game.userSide || !game.whiteRating || !game.blackRating) return null
  const gap = game.blackRating - game.whiteRating
  return game.userSide === 'w' ? gap : -gap
}

export const strengthOf = (gap: number): OpponentStrength => (gap <= -100 ? 'lower' : gap >= 100 ? 'higher' : 'similar')

/**
 * Whether a game was rated. Games played here never are. Imports store what the site said; games
 * saved before that are read from the Lichess Event tag ("Rated Blitz game", "casual rapid game"). Null means the game does not tell.
 */
export function ratedOf(game: StoredGame): boolean | null {
  if (game.source === 'local' || game.source === 'computer') return false
  if (game.rated !== undefined) return game.rated
  const word = /\[Event\s+"\s*(rated|casual)\b/i.exec(game.pgn)?.[1]?.toLowerCase()
  return word ? word === 'rated' : null
}

/** An unknown date (0) is inside "all time" only. Dates before 1970 are negative and valid. */
export function inRange(at: number, from: number | null, to: number | null = null): boolean {
  if (from === null && to === null) return true
  return at !== 0 && Number.isFinite(at) && (from === null || at >= from) && (to === null || at <= to)
}

function hasStrength(game: StoredGame, strength: OpponentStrength): boolean {
  const gap = ratingGap(game)
  return gap !== null && strengthOf(gap) === strength
}

/** Only games in which the account owner is known can count towards their statistics. */
export function ownGames(games: readonly StoredGame[], filter: StatsFilter = ALL_GAMES): StoredGame[] {
  return games
    .filter(
      (game) =>
        game.userSide !== null &&
        inRange(game.playedAt, filter.from, filter.to) &&
        (filter.speed === 'all' || game.speed === filter.speed) &&
        (filter.source === 'all' || game.source === filter.source) &&
        (!filter.side || filter.side === 'all' || game.userSide === filter.side) &&
        (!filter.rated || ratedOf(game) === true) &&
        (!filter.strength || filter.strength === 'all' || hasStrength(game, filter.strength)),
    )
    .sort((a, b) => a.playedAt - b.playedAt)
}

export interface Results {
  games: number
  win: number
  draw: number
  loss: number
  /** Share of points won, or null without finished games. */
  score: number | null
}

export function results(games: readonly StoredGame[]): Results {
  const count = { win: 0, draw: 0, loss: 0 }
  for (const game of games) {
    const result = userResult(game)
    if (result) count[result] += 1
  }
  const total = count.win + count.draw + count.loss
  return { games: total, ...count, score: total ? (count.win + count.draw / 2) / total : null }
}

const current = new WeakMap<StoredReview, StoredReview>()

/** A review of method 1 with its flags turned into the classes shown everywhere, so that every count agrees. */
function withClasses(review: StoredReview): StoredReview {
  if (review.methodVersion >= 2) return review
  const known = current.get(review)
  if (known) return known
  const value = { ...review, moves: review.moves.map((move) => ({ ...move, classification: displayKind(move) })) }
  current.set(review, value)
  return value
}

/** One review per game: the deepest, then the newest. */
export function reviewByGame(reviews: readonly StoredReview[]): Map<string, StoredReview> {
  const map = new Map<string, StoredReview>()
  for (const review of reviews) {
    const known = map.get(review.gameId)
    if (!known || review.depth > known.depth || (review.depth === known.depth && review.updatedAt > known.updatedAt)) map.set(review.gameId, review)
  }
  for (const [id, review] of map) map.set(id, withClasses(review))
  return map
}

export const userAccuracy = (game: StoredGame, review: StoredReview | undefined): number | null =>
  !review || !game.userSide ? null : game.userSide === 'w' ? review.whiteAccuracy : review.blackAccuracy

const mean = (values: readonly number[]) => (values.length ? values.reduce((a, b) => a + b, 0) / values.length : null)

export interface AccuracyPoint {
  index: number
  gameId: string
  at: number
  opponent: string
  accuracy: number
  /** Mean of this game and the ones before it, up to the window size (five by default). */
  average: number
}

export function accuracyTrend(games: readonly StoredGame[], reviews: Map<string, StoredReview>, size = 5): AccuracyPoint[] {
  const points: AccuracyPoint[] = []
  for (const game of games) {
    const accuracy = userAccuracy(game, reviews.get(game.id))
    if (accuracy === null) continue
    const window = [...(size > 1 ? points.slice(1 - size) : []).map((point) => point.accuracy), accuracy]
    points.push({ index: points.length + 1, gameId: game.id, at: game.playedAt, opponent: game.userSide === 'w' ? game.black : game.white, accuracy, average: mean(window)! })
  }
  return points
}

export interface GroupRow extends Results {
  key: string
  label: string
  accuracy: number | null
  reviewed: number
}

function groupGames(games: readonly StoredGame[], reviews: Map<string, StoredReview>, keyOf: (game: StoredGame) => string | null, labelOf: (key: string) => string): GroupRow[] {
  const groups = new Map<string, StoredGame[]>()
  for (const game of games) {
    const key = keyOf(game)
    if (key) groups.set(key, [...(groups.get(key) ?? []), game])
  }
  return [...groups]
    .map(([key, list]) => {
      const accuracies = list.map((game) => userAccuracy(game, reviews.get(game.id))).filter((value): value is number => value !== null)
      return { key, label: labelOf(key), ...results(list), accuracy: mean(accuracies), reviewed: accuracies.length }
    })
    .sort((a, b) => b.games - a.games || a.label.localeCompare(b.label))
}

/** "Sicilian Defense: Najdorf Variation" belongs to the family "Sicilian Defense". */
export const openingFamily = (name: string) => name.split(/[:,]/)[0]!.trim()

export const byOpening = (games: readonly StoredGame[], reviews: Map<string, StoredReview>) =>
  groupGames(
    games,
    reviews,
    (game) => (game.opening ? `${game.userSide}|${openingFamily(game.opening.name)}` : null),
    (key) => `${key.slice(2)} (${key[0] === 'w' ? 'White' : 'Black'})`,
  )

export const bySpeed = (games: readonly StoredGame[], reviews: Map<string, StoredReview>, labels: Record<Speed, string>) =>
  groupGames(games, reviews, (game) => game.speed, (key) => labels[key as Speed])

export type Phase = 'opening' | 'middlegame' | 'endgame'
export const PHASE_LABELS: Record<Phase, string> = { opening: 'Opening', middlegame: 'Middlegame', endgame: 'Endgame' }

/**
 * Endgame: both sides have at most 13 points of pieces besides king and pawns.
 * Opening: otherwise the first 12 moves. Everything else is the middlegame.
 */
export function phaseOf(fen: string, ply: number): Phase {
  let white = 0
  let black = 0
  for (const char of fen.split(' ')[0]!) {
    const type = char.toLowerCase()
    if (!'nbrq'.includes(type)) continue
    const value = PIECE_VALUES[type]!
    if (char === type) black += value
    else white += value
  }
  if (white <= 13 && black <= 13) return 'endgame'
  return ply <= 24 ? 'opening' : 'middlegame'
}

/** Half-moves played before the reviewed line began, read from its first position. */
export function plyOffset(review: Pick<StoredReview, 'moves'>): number {
  const [, side, , , , full] = review.moves[0]?.fenBefore.split(' ') ?? []
  return Number(full) >= 1 ? (Number(full) - 1) * 2 + (side === 'b' ? 1 : 0) : 0
}

/** The phase a reviewed move belongs to, by its move number on the score sheet. */
export const phaseOfMove = (review: Pick<StoredReview, 'moves'>, move: Pick<ReviewedMove, 'fenBefore' | 'ply'>): Phase => phaseOf(move.fenBefore, move.ply + plyOffset(review))

export interface MistakeRow {
  phase: Phase
  moves: number
  inaccuracy: number
  mistake: number
  missed: number
  blunder: number
}

export function mistakesByPhase(games: readonly StoredGame[], reviews: Map<string, StoredReview>): MistakeRow[] {
  const rows: Record<Phase, MistakeRow> = {
    opening: { phase: 'opening', moves: 0, inaccuracy: 0, mistake: 0, missed: 0, blunder: 0 },
    middlegame: { phase: 'middlegame', moves: 0, inaccuracy: 0, mistake: 0, missed: 0, blunder: 0 },
    endgame: { phase: 'endgame', moves: 0, inaccuracy: 0, mistake: 0, missed: 0, blunder: 0 },
  }
  for (const game of games) {
    const review = reviews.get(game.id)
    for (const move of review?.moves ?? []) {
      if (move.side !== game.userSide) continue
      const row = rows[phaseOfMove(review!, move)]
      row.moves += 1
      if (isError(move.classification)) row[move.classification as 'inaccuracy' | 'mistake' | 'missed' | 'blunder'] += 1
    }
  }
  return Object.values(rows)
}

export function classCounts(games: readonly StoredGame[], reviews: Map<string, StoredReview>): Partial<Record<MoveClass, number>> {
  const counts: Partial<Record<MoveClass, number>> = {}
  for (const game of games) {
    for (const move of reviews.get(game.id)?.moves ?? []) {
      if (move.side === game.userSide) counts[move.classification] = (counts[move.classification] ?? 0) + 1
    }
  }
  return counts
}

export interface ThemeRow {
  id: string
  label: string
  attempts: number
  solved: number
  rate: number
}

/** First tries only. A puzzle solved with a hint counts as unsolved here. */
export function byTheme(attempts: readonly PuzzleAttempt[]): ThemeRow[] {
  const first = attempts.filter((attempt) => attempt.rated)
  return PUZZLE_THEMES.map(({ id, label }) => {
    const list = first.filter((attempt) => attempt.themes.includes(id))
    const solved = list.filter((attempt) => attempt.solved && !attempt.usedHint).length
    return { id, label, attempts: list.length, solved, rate: list.length ? solved / list.length : 0 }
  })
    .filter((row) => row.attempts > 0)
    .sort((a, b) => a.rate - b.rate || b.attempts - a.attempts)
}

export interface ImportedRating {
  source: 'lichess' | 'chesscom'
  speed: Speed
  first: number
  latest: number
  latestAt: number
  games: number
}

/** Ratings exactly as the sites wrote them into the imported games. */
export function importedRatings(games: readonly StoredGame[]): ImportedRating[] {
  const rows = new Map<string, ImportedRating>()
  for (const game of [...games].sort((a, b) => a.playedAt - b.playedAt)) {
    if (game.source !== 'lichess' && game.source !== 'chesscom') continue
    const rating = game.userSide === 'w' ? game.whiteRating : game.blackRating
    if (!game.userSide || !rating) continue
    const key = `${game.source}|${game.speed}`
    const row = rows.get(key)
    if (row) Object.assign(row, { latest: rating, latestAt: game.playedAt, games: row.games + 1 })
    else rows.set(key, { source: game.source, speed: game.speed, first: rating, latest: rating, latestAt: game.playedAt, games: 1 })
  }
  return [...rows.values()].sort((a, b) => b.games - a.games)
}
