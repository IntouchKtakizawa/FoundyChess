/**
 * What the report says about a game beyond the class of each move. Everything here is worked out
 * from a stored review when it is shown, so older reviews get it too and nothing new is saved.
 * A value that the game is too short to support is null. docs/ANALYSIS.md explains each one.
 */
import { phaseOf, type Phase } from '@/features/stats/aggregate'
import { expectedWhite } from '@/features/engine/score'
import type { ReviewedMove, Score, Side, StoredReview } from '@/types'
import { clamp } from '@/utils'
import { moveLabel } from './commentary'
import { ANALYSIS_CONFIG } from './config'
import { displayKind } from './display'
import { gameAccuracy, isError, mateFor } from './method'

export const SUMMARY_RULES = {
  /** Moves with a real choice needed before a phase gets an accuracy. */
  minPhaseMoves: 3,
  /** The same for the consistency score. */
  minConsistencyMoves: 8,
  /** Smallest change in White's expected score that counts as a swing. */
  minSwing: 0.1,
  /** A best move is strong when the second choice was this much worse. */
  strongGap: 0.05,
  /** Accuracy points between the best and worst phase before the worst is pointed out. */
  phaseGap: 10,
  /** Pawns left to be taken before an error counts as leaving material. */
  hanging: 2,
  listLimit: 5,
  missedLimit: 8,
  adviceLimit: 3,
} as const

export const PHASES: readonly Phase[] = ['opening', 'middlegame', 'endgame']

/** A move that offered no choice says nothing about the player. */
/** Half moves already played before the reviewed line began, read from its first position. */
function plyOffset(review: StoredReview): number {
  const [, side, , , , full] = review.moves[0]?.fenBefore.split(' ') ?? []
  return Number(full) >= 1 ? (Number(full) - 1) * 2 + (side === 'b' ? 1 : 0) : 0
}

const phaseIn = (review: StoredReview, move: ReviewedMove): Phase => phaseOf(move.fenBefore, move.ply + plyOffset(review))

const chosen = (moves: readonly ReviewedMove[], side: Side) => moves.filter((move) => move.side === side && move.weight > 0)

export function phaseAccuracy(review: StoredReview, side: Side): Record<Phase, number | null> {
  const moves = chosen(review.moves, side)
  const of = (phase: Phase) => {
    const own = moves.filter((move) => phaseIn(review, move) === phase)
    return own.length < SUMMARY_RULES.minPhaseMoves ? null : gameAccuracy(own)
  }
  return { opening: of('opening'), middlegame: of('middlegame'), endgame: of('endgame') }
}

/** 100 minus the standard deviation of the move accuracies: how even the play was, not how good. */
export function consistency(review: StoredReview, side: Side): number | null {
  const values = chosen(review.moves, side).map((move) => move.accuracy)
  if (values.length < SUMMARY_RULES.minConsistencyMoves) return null
  const mean = values.reduce((sum, value) => sum + value, 0) / values.length
  const variance = values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / values.length
  return Math.round(clamp(100 - Math.sqrt(variance), 0, 100))
}

/** The evaluation before a move. Read from the move before it, which every stored review has. */
const scoreBefore = (review: StoredReview, move: ReviewedMove): Score => review.moves[move.ply - 2]?.score ?? review.startScore

export interface Swing {
  move: ReviewedMove
  before: Score
  /** Change in White's expected score: positive when White gained. */
  change: number
}

export function largestSwings(review: StoredReview): Swing[] {
  return review.moves
    .map((move) => {
      const before = scoreBefore(review, move)
      return { move, before, change: expectedWhite(move.score) - expectedWhite(before) }
    })
    .filter((swing) => Math.abs(swing.change) >= SUMMARY_RULES.minSwing)
    .sort((a, b) => Math.abs(b.change) - Math.abs(a.change) || a.move.ply - b.move.ply)
    .slice(0, SUMMARY_RULES.listLimit)
}

/** A long mate left on the board by an otherwise sound move is not a chance thrown away. */
const missedMate = (move: ReviewedMove) =>
  move.missedMateIn !== null && (move.missedMateIn <= ANALYSIS_CONFIG.missed.mateWithin || isError(displayKind(move)))

/** The costliest chances let go, in game order. */
export function missedChances(review: StoredReview): ReviewedMove[] {
  return review.moves
    .filter((move) => move.missedOpportunity || displayKind(move) === 'missed' || missedMate(move))
    .sort((a, b) => b.loss - a.loss || a.ply - b.ply)
    .slice(0, SUMMARY_RULES.missedLimit)
    .sort((a, b) => a.ply - b.ply)
}

const STRENGTH: Partial<Record<ReviewedMove['classification'], number>> = { brilliant: 0, great: 1, best: 2 }

/** Takes back on the square where the previous move captured. */
function isRecapture(review: StoredReview, move: ReviewedMove): boolean {
  const previous = review.moves[move.ply - 2]
  return Boolean(previous?.san.includes('x') && previous.uci.slice(2, 4) === move.uci.slice(2, 4))
}

/**
 * A best move with a gap large enough for Great was refused that class as obvious,
 * so only smaller gaps are listed next to the brilliant and great moves.
 */
function strongBest(review: StoredReview, move: ReviewedMove): boolean {
  return !move.forced && move.gap >= SUMMARY_RULES.strongGap && move.gap < ANALYSIS_CONFIG.great.minGap && !isRecapture(review, move)
}

export function strongestMoves(review: StoredReview): ReviewedMove[] {
  return review.moves
    .filter((move) => {
      const kind = displayKind(move)
      return kind === 'brilliant' || kind === 'great' || (kind === 'best' && strongBest(review, move))
    })
    .sort((a, b) => STRENGTH[displayKind(a)]! - STRENGTH[displayKind(b)]! || b.gap - a.gap || a.ply - b.ply)
    .slice(0, SUMMARY_RULES.listLimit)
}

export interface OpeningSummary {
  /** Half-moves from the start that stayed in named theory. */
  theoryPlies: number
  /** The first move outside theory, when the game had any theory at all. */
  leftBook: ReviewedMove | null
  /** The last move of the opening phase, whose evaluation says how the opening went. */
  last: ReviewedMove | null
}

export function openingSummary(review: StoredReview): OpeningSummary {
  const end = review.moves.findIndex((move) => !move.isTheory)
  const theoryPlies = end === -1 ? review.moves.length : end
  return {
    theoryPlies,
    leftBook: theoryPlies > 0 ? (review.moves[theoryPlies] ?? null) : null,
    last: review.moves.findLast((move) => phaseIn(review, move) === 'opening') ?? null,
  }
}

export interface Advice {
  id: 'mate' | 'king' | 'material' | 'chance' | 'phase' | 'replay'
  text: string
  /** The move the advice is about. */
  ply?: number
}

const label = (move: ReviewedMove) => moveLabel(move.fenBefore, move.san)

/**
 * Up to three things to work on for one side. Each one needs a move in the game that shows it,
 * so a game without such a move gets no advice instead of general advice.
 */
export function advice(review: StoredReview, side: Side): Advice[] {
  const own = review.moves.filter((move) => move.side === side)
  const errors = own.filter((move) => isError(displayKind(move)))
  const out: Advice[] = []

  const mate = own.find(missedMate)
  if (mate) out.push({ id: 'mate', ply: mate.ply, text: `Look at every check before moving. A mate in ${mate.missedMateIn} was available at ${label(mate)}.` })

  const mated = errors.find((move) => (mateFor(move.score, side) ?? 1) < 0 && (mateFor(scoreBefore(review, move), side) ?? 1) > 0)
  if (mated) out.push({ id: 'king', ply: mated.ply, text: `Check the opponent's threats against your king. ${label(mated)} allowed a forced mate.` })

  const hanging = errors.filter((move) => (move.offered ?? 0) >= SUMMARY_RULES.hanging)
  if (hanging[0]) {
    out.push({
      id: 'material',
      ply: hanging[0].ply,
      text: `Before moving, check what can be captured. ${hanging.length === 1 ? 'One error' : `${hanging.length} errors`} left material to be taken, first at ${label(hanging[0])}.`,
    })
  }

  const chance = own.find((move) => move.missedOpportunity && move.missedMateIn === null)
  if (chance) {
    out.push({
      id: 'chance',
      ply: chance.ply,
      text: `After each reply, ask what it left undone. A chance to do better went unused at ${label(chance)}${chance.bestSan ? `, where ${chance.bestSan} was stronger` : ''}.`,
    })
  }

  const phases = phaseAccuracy(review, side)
  const measured = PHASES.flatMap((phase) => (phases[phase] === null ? [] : [{ phase, value: phases[phase] }])).sort((a, b) => a.value - b.value)
  const [worst, best] = [measured[0], measured.at(-1)]
  if (worst && best && best.value - worst.value >= SUMMARY_RULES.phaseGap) {
    out.push({ id: 'phase', text: `Spend study time on the ${worst.phase}: ${worst.value.toFixed(1)} accuracy there, against ${best.value.toFixed(1)} in the ${best.phase}.` })
  }

  if (!out.length && errors.length) {
    const worstMove = errors.reduce((a, b) => (b.loss > a.loss ? b : a))
    out.push({ id: 'replay', ply: worstMove.ply, text: `Replay the position before ${label(worstMove)}, the largest slip${worstMove.bestSan ? `. ${worstMove.bestSan} was stronger` : ''}.` })
  }
  return out.slice(0, SUMMARY_RULES.adviceLimit)
}
