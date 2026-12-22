import { Chess, type Move, type Square } from 'chess.js'
import { biggestThreat, exchangeGain } from '@/features/chess/exchange'
import { lineToSan, opposite, PIECE_VALUES, sideToMove, type Ending } from '@/features/chess/position'
import { expectedFor } from '@/features/engine/score'
import type { EngineLine, MoveJudgement, Score } from '@/types'
import { ANALYSIS_CONFIG, type AnalysisConfig } from './config'
import { centipawnLoss, classifyMove, expectedLoss, mateFor, needsOpponentLoss, type MoveFacts } from './method'

/** The evaluation of one position, reduced to what judging a move needs. */
export interface PositionEval {
  score: Score
  /** Engine lines, best first. Empty when the game is over. */
  lines: readonly EngineLine[]
  depth: number
  settledDepth: number
}

export interface PlayedPly {
  san: string
  uci: string
  fen: string
}

export interface JudgeInput {
  fenBefore: string
  move: PlayedPly
  /** The move played just before this one. */
  previous?: PlayedPly
  before: PositionEval
  after: PositionEval
  /** Evaluation before the opponent's last move. Tells whether the opponent had just erred. */
  beforeOpponent?: Score
  isTheory: boolean
}

export interface Judged {
  judgement: MoveJudgement
  /** Set when `beforeOpponent` was missing and could change the class. */
  needsOpponent: boolean
}

/** Games that are over need no engine. */
export function finalEval(ending: Extract<Ending, { over: true }>): PositionEval {
  return { score: ending.winner ? { kind: 'mate', moves: 0, winner: ending.winner } : { kind: 'cp', cp: 0 }, lines: [], depth: 0, settledDepth: 0 }
}

/**
 * Judges one move from the evaluations of the positions before and after it. Reviews and
 * live analysis both use this function, so the same evaluations always give the same class.
 */
export function judgeMove(input: JudgeInput, config: AnalysisConfig = ANALYSIS_CONFIG): Judged {
  const { fenBefore, move, previous, before, after } = input
  const side = sideToMove(fenBefore)
  const [best, second] = before.lines
  const isEngineChoice = best?.pv[0] === move.uci
  // The search before the move compares its lines directly. Other moves are judged by the
  // search of the position they led to. A finished game is a fact and needs no estimate.
  const compared = after.lines.length ? before.lines.find((line) => line.pv[0] === move.uci)?.score : undefined
  const playedScore = compared ?? after.score

  const expectedBefore = expectedFor(before.score, side)
  const expectedAfter = isEngineChoice ? expectedBefore : Math.min(expectedBefore, expectedFor(playedScore, side))
  const expectedSecond = second ? expectedFor(second.score, side) : null
  const legalMoves = new Chess(fenBefore).moves().length
  const won = gainOf(fenBefore, move)
  const offered = materialOffered(fenBefore, move)
  const mateBefore = mateFor(before.score, side)
  // The search before the move counts the move itself as part of a mate. The search after it does not.
  const mateFound = mateFor(playedScore, side)
  const mateAfter = compared && mateFound !== null && mateFound > 0 ? mateFound - 1 : mateFound
  const facts: MoveFacts = {
    before: expectedBefore,
    after: expectedAfter,
    second: legalMoves === 1 ? null : expectedSecond,
    isEngineChoice,
    settledDepth: before.settledDepth,
    doubt: isEngineChoice ? Math.max(0, expectedBefore - expectedFor(after.score, side)) : 0,
    legalMoves,
    offered,
    // A pawn that becomes a queen is as plain as a free piece. Another choice of piece is not.
    easyGain: won && !/=[NBR]/.test(move.san) ? won - exchangeGain(move.fen, move.uci.slice(2, 4)) : 0,
    isRecapture: Boolean(previous?.san.includes('x') && previous.uci.slice(2, 4) === move.uci.slice(2, 4)),
    isTheory: input.isTheory,
    mateBefore,
    mateAfter,
    opponentLoss: input.beforeOpponent ? Math.max(0, expectedBefore - expectedFor(input.beforeOpponent, side)) : null,
  }
  const classification = classifyMove(facts, config)
  // Material that is simply lost is not a sacrifice, even when the position is still fine.
  const isSacrifice = offered >= config.brilliant.minOffered && expectedAfter >= config.brilliant.minExpected && expectedLoss(facts) <= config.loss.good
  return {
    needsOpponent: Boolean(previous) && needsOpponentLoss(facts, config),
    judgement: {
      side,
      san: move.san,
      uci: move.uci,
      fenBefore,
      fenAfter: move.fen,
      previousScore: before.score,
      score: after.score,
      bestUci: best?.pv[0] ?? null,
      bestSan: best ? (lineToSan(fenBefore, best.pv, 1)[0] ?? null) : null,
      bestLine: best ? lineToSan(fenBefore, best.pv, 8) : [],
      replyLine: after.lines[0] ? lineToSan(move.fen, after.lines[0].pv, 8) : [],
      secondSan: isEngineChoice && second ? (lineToSan(fenBefore, second.pv, 1)[0] ?? null) : null,
      loss: expectedLoss(facts),
      cpLoss: centipawnLoss(before.score, playedScore, side, isEngineChoice),
      gap: round(facts.second === null ? 0 : Math.max(0, expectedBefore - facts.second)),
      expectedBefore: round(expectedBefore),
      expectedAfter: round(expectedAfter),
      classification,
      isTheory: input.isTheory,
      isSacrifice,
      forced: legalMoves === 1,
      offered,
      missedMateIn: mateBefore !== null && mateBefore > 0 && !(mateFound !== null && mateFound >= 0) ? mateBefore : null,
      missedOpportunity: classification === 'missed',
      depth: after.lines.length ? Math.min(before.depth, after.depth) : before.depth,
    },
  }
}

export const round = (value: number) => Math.round(value * 10_000) / 10_000

/** Points a move adds at once: the piece it takes, and what a pawn turns into. */
function gainOf(fenBefore: string, move: PlayedPly): number {
  const made = move.uci.length > 4 ? PIECE_VALUES[move.uci[4]!]! - PIECE_VALUES.p! : 0
  if (!move.san.includes('x')) return made
  const target = new Chess(fenBefore).get(move.uci.slice(2, 4) as Square)
  return made + (target ? PIECE_VALUES[target.type]! : PIECE_VALUES.p!) // an empty target square means en passant
}

const gainOfMove = (move: Move) => (move.captured ? PIECE_VALUES[move.captured]! : 0) + (move.promotion ? PIECE_VALUES[move.promotion]! - PIECE_VALUES.p! : 0)

/**
 * Pawns given up by a move: what the opponent can now win by force on one square, minus
 * what the move itself won, compared with the safest legal move. Leaving an attacked piece
 * where it is therefore counts as an offer, but a piece that cannot be saved does not.
 */
export function materialOffered(fenBefore: string, move: PlayedPly): number {
  const given = takeable(move.fen, gainOf(fenBefore, move))
  if (given <= 0) return 0
  const chess = new Chess(fenBefore)
  let least = given
  for (const other of chess.moves({ verbose: true })) {
    least = Math.min(least, Math.max(0, biggestThreat(other.after).gain - gainOfMove(other)))
    if (least === 0) break
  }
  return given - least
}

/**
 * The most the side to move can win with one capture, after `won` points it has just lost.
 * A capture that lets the other side take at least as much elsewhere is a trade and wins nothing.
 */
function takeable(fen: string, won: number): number {
  if (biggestThreat(fen).gain <= won) return 0
  let most = 0
  for (const capture of new Chess(fen).moves({ verbose: true })) {
    if (!capture.captured) continue
    const gain = PIECE_VALUES[capture.captured]! - exchangeGain(capture.after, capture.to)
    if (gain - won > most && winsBack(capture) < gain) most = gain - won
  }
  return most
}

/**
 * The most the other side can win at once by a capture on another square. A quiet promotion
 * does not count: giving a piece to get a pawn through is a sacrifice, not a trade.
 */
function winsBack(capture: Move): number {
  let most = 0
  for (const reply of new Chess(capture.after).moves({ verbose: true })) {
    if (reply.to === capture.to || !reply.captured) continue
    most = Math.max(most, gainOfMove(reply) - exchangeGain(reply.after, reply.to))
  }
  return most
}

/** The same position with the other side to move. Null in check, because a check cannot be passed. */
export function passTurn(fen: string): string | null {
  const fields = fen.split(' ')
  fields[1] = opposite(sideToMove(fen))
  fields[3] = '-'
  try {
    if (new Chess(fen).inCheck()) return null
    return new Chess(fields.join(' ')).fen()
  } catch {
    return null
  }
}
