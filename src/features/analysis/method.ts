import type { MoveClass, Score, Side } from '@/types'
import { clamp } from '@/utils'
import { ANALYSIS_CONFIG, type AnalysisConfig } from './config'

/**
 * The FoundyChess review method. docs/ANALYSIS.md explains it.
 * Increase METHOD_VERSION when a change would alter existing results.
 */
export const METHOD_VERSION = 3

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
  /**
   * Expected score by which the search after the engine's own choice came out worse than the
   * search before it. It never adds to the loss, but a move in doubt gets no special praise.
   */
  doubt: number
  legalMoves: number
  /** Net pawns offered: positive when the move gives up material the opponent can take. */
  offered: number
  /** Material the move wins outright by a capture or by making a queen, after recaptures. */
  easyGain: number
  /** The move recaptures on the square where a piece was just taken. */
  isRecapture: boolean
  /** The position after the move is in the opening book, and so was every one before it. */
  isTheory: boolean
  /** Moves until mate: positive when the mover gives mate, negative when the mover gets mated. */
  mateBefore: number | null
  /** The same after the move. 0 means the move was checkmate. */
  mateAfter: number | null
  /** What the opponent's last move gave away. Null when unknown or when there was none. */
  opponentLoss: number | null
}

const round = (value: number) => Math.round(value * 10_000) / 10_000

/** Rounded to four decimals so that thresholds do not depend on floating-point noise. */
export function expectedLoss(facts: Pick<MoveFacts, 'before' | 'after' | 'isEngineChoice'>): number {
  return facts.isEngineChoice ? 0 : round(Math.max(0, facts.before - facts.after))
}

/** Centipawns lost by the mover. Forced mates have no centipawn value, so the result is then null. */
export function centipawnLoss(before: Score, after: Score, side: Side, isEngineChoice: boolean): number | null {
  if (before.kind === 'mate' || after.kind === 'mate') return null
  if (isEngineChoice) return 0
  return Math.max(0, side === 'w' ? before.cp - after.cp : after.cp - before.cp)
}

function byLoss(loss: number, limits: AnalysisConfig['loss']): MoveClass {
  if (loss <= limits.best) return 'best'
  if (loss <= limits.excellent) return 'excellent'
  if (loss <= limits.good) return 'good'
  if (loss <= limits.inaccuracy) return 'inaccuracy'
  if (loss <= limits.mistake) return 'mistake'
  return 'blunder'
}

function isBrilliant(facts: MoveFacts, gap: number, { brilliant: rule }: AnalysisConfig): boolean {
  if (!facts.isEngineChoice || facts.isRecapture || facts.second === null || facts.legalMoves < rule.minLegalMoves) return false
  if (gap < rule.minNeed || facts.doubt > rule.maxDoubt) return false
  if (facts.offered < rule.minOffered || facts.after < rule.minExpected || facts.second >= rule.maxSecond) return false
  const hard = facts.settledDepth >= rule.minSettledDepth || (gap >= rule.minGap && facts.settledDepth >= rule.seenDepth)
  return hard
}

function isGreat(facts: MoveFacts, gap: number, { great: rule }: AnalysisConfig): boolean {
  if (!facts.isEngineChoice || facts.isRecapture || facts.second === null || facts.legalMoves < rule.minLegalMoves) return false
  if (facts.easyGain >= rule.obviousGain || facts.before <= rule.minExpected || facts.second >= rule.maxSecond) return false
  return gap >= rule.minGap && facts.doubt <= rule.maxDoubt && facts.settledDepth >= rule.minSettledDepth
}

/**
 * Mates are compared by who mates and how fast. Expected score cannot do this, because it
 * is 1 for every mate. Null when the ordinary rules should decide.
 */
function byMate(facts: MoveFacts, loss: number, config: AnalysisConfig): MoveClass | null {
  const { mateBefore, mateAfter } = facts
  if (mateAfter === 0) return 'best'
  if (mateBefore !== null && mateBefore > 0) {
    if (mateAfter !== null && mateAfter > 0) {
      if (facts.isEngineChoice) return 'best'
      // Perfect play shortens a mate by one move.
      const delay = mateAfter - (mateBefore - 1)
      return delay <= 0 ? 'best' : delay <= config.mate.excellentDelay ? 'excellent' : 'good'
    }
    const stillFine = mateAfter === null && facts.after >= config.missed.minExpectedAfter
    return mateBefore <= config.missed.mateWithin && stillFine ? 'missed' : null
  }
  if (mateAfter !== null && mateAfter < 0 && !facts.isEngineChoice) {
    if (mateBefore !== null) return mateAfter <= mateBefore + 1 ? 'best' : 'good'
    // Walking into a forced mate is never a small slip, even in a bad position.
    const kind = byLoss(loss, config.loss)
    return kind === 'mistake' || kind === 'blunder' ? kind : 'inaccuracy'
  }
  return null
}

/** Precedence: book, brilliant, great, mates, missed opportunity, then the size of the loss. */
export function classifyMove(facts: MoveFacts, config: AnalysisConfig = ANALYSIS_CONFIG): MoveClass {
  const loss = expectedLoss(facts)
  const gap = facts.second === null ? 0 : Math.max(0, facts.before - facts.second)
  const delivered = facts.mateAfter === 0
  const letMateGo = (facts.mateBefore ?? 0) > 0 && (facts.mateAfter ?? -1) < 0
  if (facts.isTheory && !delivered && !letMateGo && loss <= config.book.maxLoss) return 'book'
  if (!delivered && isBrilliant(facts, gap, config)) return 'brilliant'
  if (!delivered && isGreat(facts, gap, config)) return 'great'
  const mate = byMate(facts, loss, config)
  if (mate) return mate
  const { missed } = config
  if (facts.opponentLoss !== null && facts.opponentLoss >= missed.opponentLoss && loss >= missed.minLoss && facts.after >= missed.minExpectedAfter) return 'missed'
  return byLoss(loss, config.loss)
}

/** True when only the opponent's previous move is missing to tell a missed chance from a plain error. */
export function needsOpponentLoss(facts: MoveFacts, config: AnalysisConfig = ANALYSIS_CONFIG): boolean {
  return facts.opponentLoss === null && classifyMove(facts, config) !== classifyMove({ ...facts, opponentLoss: 1 }, config)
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

/** Moves until mate from one side's view: positive when `side` mates, negative when it is mated. */
export function mateFor(score: Score, side: Side): number | null {
  if (score.kind !== 'mate') return null
  return score.winner === side ? score.moves : -score.moves || 0
}

export const CLASS_INFO: Record<MoveClass, { label: string; glyph: string; color: string; meaning: string }> = {
  brilliant: { label: 'Brilliant', glyph: '!!', color: 'var(--c-brilliant)', meaning: 'A sound sacrifice that was hard to find and needed.' },
  great: { label: 'Great', glyph: '!', color: 'var(--c-great)', meaning: 'The only move that held the evaluation, and not an obvious one.' },
  best: { label: 'Best', glyph: '★', color: 'var(--c-best)', meaning: 'The engine\'s choice, or just as good.' },
  excellent: { label: 'Excellent', glyph: '✓', color: 'var(--c-excellent)', meaning: 'Almost nothing lost.' },
  good: { label: 'Good', glyph: '·', color: 'var(--c-good)', meaning: 'Playable, with a slightly better option.' },
  book: { label: 'Book', glyph: '≡', color: 'var(--c-book)', meaning: 'A known opening move that the engine does not refute.' },
  inaccuracy: { label: 'Inaccuracy', glyph: '?!', color: 'var(--c-inaccuracy)', meaning: 'Gave away 5 to 10 points of expected score.' },
  mistake: { label: 'Mistake', glyph: '?', color: 'var(--c-mistake)', meaning: 'Gave away 10 to 20 points of expected score.' },
  missed: { label: 'Missed Opportunity', glyph: '⨯', color: 'var(--c-missed)', meaning: 'Let a short mate or the opponent\'s error go, without losing the thread.' },
  blunder: { label: 'Blunder', glyph: '??', color: 'var(--c-blunder)', meaning: 'Gave away more than 20 points of expected score.' },
}

export const CLASS_ORDER = Object.keys(CLASS_INFO) as MoveClass[]
/** Moves that count as errors in statistics. */
export const isError = (value: MoveClass) => value === 'inaccuracy' || isSerious(value)
export const isSerious = (value: MoveClass) => value === 'mistake' || value === 'missed' || value === 'blunder'
