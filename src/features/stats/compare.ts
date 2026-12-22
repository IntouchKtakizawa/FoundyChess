import { moveLabel } from '@/features/analysis/commentary'
import { displayKind } from '@/features/analysis/display'
import { consistency, largestSwings, openingSummary, phaseAccuracy } from '@/features/analysis/summary'
import { userResult } from '@/features/chess/library'
import { expectedFor } from '@/features/engine/score'
import { opponentOf, userRating } from '@/features/games/view'
import type { MoveClass, Score, Side, StoredGame, StoredReview } from '@/types'
import { userAccuracy, type Phase } from './aggregate'
import { gameClocks, gameTime, type GameTime } from './time'

export const COMPARE_RULES = {
  /** Choices with a centipawn value needed before their average is shown. */
  minCentipawnMoves: 8,
} as const

export interface CurvePoint {
  /** Half-moves from the initial position of chess, so games that start later line up. */
  ply: number
  /** "12... Nf6", or "Start". */
  label: string
  /** Evaluation from the account owner's side. */
  score: Score
  expected: number
}

export interface ReviewFigures {
  accuracy: number | null
  phases: Record<Phase, number | null>
  consistency: number | null
  classes: Partial<Record<MoveClass, number>>
  /** The largest change of the expected score, positive when the account owner gained. */
  swing: { label: string; ply: number; change: number } | null
  /** Average centipawns lost per choice. Moves that involve a forced mate have no centipawn value. */
  centipawns: { value: number | null; moves: number }
  theoryPlies: number
  curve: CurvePoint[]
}

export interface GameFigures {
  game: StoredGame
  side: Side
  result: 'win' | 'draw' | 'loss' | null
  opponent: string
  ownRating: number | null
  opponentRating: number | null
  /** Opponent minus owner. */
  ratingGap: number | null
  time: GameTime | null
  /** Null when the game has no review. */
  review: (ReviewFigures & { source: StoredReview }) | null
}

/** Mates and centipawns are stored from White's side. */
export const scoreFor = (score: Score, side: Side): Score =>
  side === 'w' ? score : score.kind === 'cp' ? { kind: 'cp', cp: -score.cp || 0 } : { ...score, winner: score.winner === 'w' ? 'b' : 'w' }

function curve(review: StoredReview, side: Side): CurvePoint[] {
  const [, turn, , , , full] = review.moves[0]?.fenBefore.split(' ') ?? []
  const offset = Number(full) >= 1 ? (Number(full) - 1) * 2 + (turn === 'b' ? 1 : 0) : 0
  const point = (ply: number, label: string, score: Score): CurvePoint => ({ ply, label, score: scoreFor(score, side), expected: expectedFor(score, side) })
  return [point(offset, 'Start', review.startScore), ...review.moves.map((move) => point(offset + move.ply, moveLabel(move.fenBefore, move.san), move.score))]
}

function reviewFigures(game: StoredGame, side: Side, review: StoredReview): ReviewFigures {
  const own = review.moves.filter((move) => move.side === side)
  const classes: ReviewFigures['classes'] = {}
  for (const move of own) classes[displayKind(move)] = (classes[displayKind(move)] ?? 0) + 1
  const lost = own.flatMap((move) => (move.weight > 0 && typeof move.cpLoss === 'number' ? [move.cpLoss] : []))
  const swing = largestSwings(review)[0]
  return {
    accuracy: userAccuracy(game, review),
    phases: phaseAccuracy(review, side),
    consistency: consistency(review, side),
    classes,
    swing: swing ? { label: moveLabel(swing.move.fenBefore, swing.move.san), ply: swing.move.ply, change: side === 'w' ? swing.change : -swing.change } : null,
    centipawns: { value: lost.length >= COMPARE_RULES.minCentipawnMoves ? lost.reduce((a, b) => a + b, 0) / lost.length : null, moves: lost.length },
    theoryPlies: openingSummary(review).theoryPlies,
    curve: curve(review, side),
  }
}

/** Everything the comparison shows about one game, from the account owner's side. Null when that side is unknown. */
export function gameFigures(game: StoredGame, review: StoredReview | undefined): GameFigures | null {
  const side = game.userSide
  const opponent = opponentOf(game)
  if (!side || !opponent) return null
  const own = userRating(game)
  return {
    game,
    side,
    result: userResult(game),
    opponent: opponent.name,
    ownRating: own,
    opponentRating: opponent.rating,
    ratingGap: own === null || opponent.rating === null ? null : opponent.rating - own,
    time: gameTime(gameClocks(game)),
    review: review?.moves.length ? { ...reviewFigures(game, side, review), source: review } : null,
  }
}

/** The two latest games to compare: reviewed ones first, then any others. */
export function defaultPair(games: readonly StoredGame[], reviews: Map<string, StoredReview>): StoredGame[] {
  return games
    .filter((game) => game.userSide !== null)
    .sort((a, b) => Number(reviews.has(b.id)) - Number(reviews.has(a.id)) || b.playedAt - a.playedAt)
    .slice(0, 2)
}

/** Every word must occur in the opponent, the opening, the result, the time control or the date. */
export function searchGames(games: readonly StoredGame[], query: string, describe: (game: StoredGame) => string): StoredGame[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  return games.filter((game) => {
    const text = describe(game).toLowerCase()
    return words.every((word) => text.includes(word))
  })
}

/** Why two reviews are not strictly comparable, or null when they are. */
export function reviewMismatch(a: StoredReview, b: StoredReview): string | null {
  const reasons = [
    a.depth !== b.depth && `depth ${a.depth} and depth ${b.depth}`,
    a.methodVersion !== b.methodVersion && `versions ${a.methodVersion} and ${b.methodVersion} of the review method`,
  ].filter(Boolean)
  return reasons.length ? `These reviews used ${reasons.join(', and ')}, so small differences between them mean little.` : null
}
