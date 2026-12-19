import type { MoveClass, Score } from '@/types'
import { clamp } from '@/utils'

/**
 * The FoundyChess review method. docs/ANALYSIS.md explains every constant.
 * Increase METHOD_VERSION when a change would alter existing results.
 */
export const METHOD_VERSION = 1

export const THRESHOLDS = {
  best: 0.005,
  excellent: 0.02,
  good: 0.05,
  inaccuracy: 0.1,
  mistake: 0.2,
} as const

/** Second-best move must be this much worse for a move to count as "the only move". */
const GREAT_GAP = 0.1
/** Search depth from which a move counts as hard to see. */
const HARD_DEPTH = 7
/** Below this depth a move is obvious at first sight, such as mate in one. */
const SEEN_DEPTH = 3
const DECAY = 4

export interface MoveFacts {
  /** Expected score for the mover before the move, with best play. */
  before: number
  /** Expected score for the mover after the played move. */
  after: number
  /** Expected score of the second-best move, or null when only one move was legal. */
  second: number | null
  isEngineChoice: boolean
  /** Depth at which the engine settled on its first choice. */
  settledDepth: number
  /** Net pawns offered: positive when the move gives up material the opponent can take. */
  offered: number
  /** The move recaptures on the square where a piece was just taken. */
  isRecapture: boolean
  /** Fastest forced mate the mover had, if any. */
  mateBefore: number | null
  /** Whether the mover still has a forced mate after the move. */
  mateKept: boolean
}

/** Rounded to four decimals so that thresholds do not depend on floating-point noise. */
export function expectedLoss(facts: Pick<MoveFacts, 'before' | 'after' | 'isEngineChoice'>): number {
  return facts.isEngineChoice ? 0 : Math.round(Math.max(0, facts.before - facts.after) * 10_000) / 10_000
}

export function classifyMove(facts: MoveFacts): MoveClass {
  const loss = expectedLoss(facts)
  const onlyMove = facts.second === null
  const gap = facts.second === null ? 0 : Math.max(0, facts.before - facts.second)

  if (loss <= THRESHOLDS.excellent && !onlyMove) {
    const hard = facts.settledDepth >= HARD_DEPTH || gap >= GREAT_GAP
    const stillMatters = (facts.second ?? 0) < 0.9
    const sound = facts.after >= 0.5
    if (facts.isEngineChoice && facts.offered >= 2 && hard && stillMatters && sound && !facts.isRecapture) return 'brilliant'
    if (facts.isEngineChoice && gap >= GREAT_GAP && facts.settledDepth >= SEEN_DEPTH && !facts.isRecapture && facts.before > 0.1) return 'great'
  }
  if (loss <= THRESHOLDS.best) return 'best'

  let result: MoveClass
  if (loss <= THRESHOLDS.excellent) result = 'excellent'
  else if (loss <= THRESHOLDS.good) result = 'good'
  else if (loss <= THRESHOLDS.inaccuracy) result = 'inaccuracy'
  else if (loss <= THRESHOLDS.mistake) result = 'mistake'
  else result = 'blunder'

  // Letting a short forced mate go costs little expected score in a winning position,
  // but it is still worth pointing out.
  const missedShortMate = facts.mateBefore !== null && facts.mateBefore <= 3 && !facts.mateKept
  if (missedShortMate && (result === 'excellent' || result === 'good')) return 'inaccuracy'
  return result
}

/** 100 for no loss, falling exponentially: 0.05 lost gives 82, 0.1 gives 67, 0.25 gives 37. */
export function moveAccuracy(loss: number): number {
  return 100 * Math.exp(-DECAY * clamp(loss, 0, 1))
}

/**
 * How much a move counts towards game accuracy. Choices in balanced positions and
 * choices where alternatives differ weigh more than moves in decided games.
 */
export function moveWeight(before: number, gap: number): number {
  const balance = 4 * before * (1 - before)
  return 0.25 + 0.75 * balance + 2 * clamp(gap, 0, 0.5)
}

/** Weighted mean of move accuracies. Null when the side never had a real choice. */
export function gameAccuracy(moves: readonly { accuracy: number; weight: number }[]): number | null {
  const total = moves.reduce((sum, move) => sum + move.weight, 0)
  if (total === 0) return null
  const value = moves.reduce((sum, move) => sum + move.accuracy * move.weight, 0) / total
  return Math.round(clamp(value, 0, 100) * 10) / 10
}

export function mateFor(score: Score, side: 'w' | 'b'): number | null {
  return score.kind === 'mate' && score.winner === side ? score.moves : null
}

export const CLASS_INFO: Record<MoveClass, { label: string; glyph: string; color: string; meaning: string }> = {
  brilliant: { label: 'Brilliant', glyph: '!!', color: 'var(--c-brilliant)', meaning: 'A sound sacrifice that was hard to find and kept at least equality.' },
  great: { label: 'Great', glyph: '!', color: 'var(--c-great)', meaning: 'The only move that held the evaluation, and not an obvious one.' },
  best: { label: 'Best', glyph: '★', color: 'var(--c-best)', meaning: 'The engine\'s choice, or just as good.' },
  excellent: { label: 'Excellent', glyph: '✓', color: 'var(--c-excellent)', meaning: 'Almost nothing lost.' },
  good: { label: 'Good', glyph: '·', color: 'var(--c-good)', meaning: 'Playable, with a slightly better option.' },
  inaccuracy: { label: 'Inaccuracy', glyph: '?!', color: 'var(--c-inaccuracy)', meaning: 'Gave away 5 to 10 points of expected score, or missed a short mate.' },
  mistake: { label: 'Mistake', glyph: '?', color: 'var(--c-mistake)', meaning: 'Gave away 10 to 20 points of expected score.' },
  blunder: { label: 'Blunder', glyph: '??', color: 'var(--c-blunder)', meaning: 'Gave away more than 20 points of expected score.' },
}

export const CLASS_ORDER = Object.keys(CLASS_INFO) as MoveClass[]
export const isError = (value: MoveClass) => value === 'inaccuracy' || value === 'mistake' || value === 'blunder'
export const isSerious = (value: MoveClass) => value === 'mistake' || value === 'blunder'
