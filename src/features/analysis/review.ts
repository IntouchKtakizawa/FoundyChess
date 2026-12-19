import { Chess } from 'chess.js'
import { biggestThreat } from '@/features/chess/exchange'
import { isClaimable, lineToSan, opposite, PIECE_VALUES, positionStatus, sideToMove } from '@/features/chess/position'
import { SearchCancelled, type SearchRequest, type SearchResult, type SearchUpdate } from '@/features/engine/client'
import { expectedFor } from '@/features/engine/score'
import type { ReviewDepth, ReviewedMove, Score, StoredReview } from '@/types'
import { classifyMove, expectedLoss, gameAccuracy, isError, mateFor, METHOD_VERSION, moveAccuracy, moveWeight } from './method'

export const REVIEW_PRESETS: Record<ReviewDepth, { label: string; depth: number; hint: string }> = {
  quick: { label: 'Quick', depth: 10, hint: 'Depth 10. Finds clear mistakes.' },
  standard: { label: 'Standard', depth: 13, hint: 'Depth 13. A good balance.' },
  deep: { label: 'Deep', depth: 16, hint: 'Depth 16. Slower, most reliable.' },
}

export interface PlayedPly {
  san: string
  uci: string
  fen: string
}

interface PositionEval {
  score: Score
  result: SearchResult | null
}

type Search = (request: SearchRequest, onUpdate?: (update: SearchUpdate) => void, signal?: AbortSignal) => Promise<SearchResult>

export interface ReviewInput {
  gameId: string
  startFen: string
  moves: readonly PlayedPly[]
  preset: ReviewDepth
  search: Search
  engineName: () => string
  isTheory?: (fen: string) => boolean
  onProgress?: (done: number, total: number) => void
  signal?: AbortSignal
}

/**
 * Evaluates every position at a fixed depth and turns the results into a review.
 * Fixed depth, one thread and a cleared hash table make it reproducible: the same
 * game, preset and engine version always give the same numbers.
 */
export async function reviewGame(input: ReviewInput): Promise<StoredReview> {
  const { startFen, moves, preset, search, signal } = input
  const { depth } = REVIEW_PRESETS[preset]
  const fens = [startFen, ...moves.map((move) => move.fen)]
  const evals: PositionEval[] = []
  for (const [index, fen] of fens.entries()) {
    if (signal?.aborted) throw new SearchCancelled()
    input.onProgress?.(index, fens.length)
    evals.push(await evaluate(fens.slice(0, index + 1), fen, index === fens.length - 1, () => search({ fen, depth, lines: 2, hash: 16, newGame: index === 0 }, undefined, signal)))
  }
  input.onProgress?.(fens.length, fens.length)
  return assembleReview(input, depth, fens, evals)
}

async function evaluate(path: readonly string[], fen: string, isLast: boolean, run: () => Promise<SearchResult>): Promise<PositionEval> {
  const status = positionStatus(path)
  // An unclaimed draw is not the end: what the players did next still has to be judged.
  if (status.over && (isLast || !isClaimable(status))) {
    return {
      result: null,
      score: status.winner ? { kind: 'mate', moves: 0, winner: status.winner } : { kind: 'cp', cp: 0 },
    }
  }
  const result = await run()
  const first = result.lines[0]
  if (!first) throw new Error(`Stockfish gave no evaluation for ${fen}`)
  return { result, score: first.score }
}

function assembleReview(input: ReviewInput, depth: number, fens: readonly string[], evals: readonly PositionEval[]): StoredReview {
  const reviewed: ReviewedMove[] = []
  let inTheory = true
  for (const [index, move] of input.moves.entries()) {
    const fenBefore = fens[index]!
    const side = sideToMove(fenBefore)
    const before = evals[index]!
    const after = evals[index + 1]!
    const lines = before.result?.lines ?? []
    const best = lines[0]
    const second = lines[1]
    const isEngineChoice = best?.pv[0] === move.uci
    // The same search compares the first two moves directly. Other moves are judged by
    // the search of the position they led to.
    const playedScore = isEngineChoice ? best!.score : second?.pv[0] === move.uci ? second.score : after.score

    const expectedBefore = expectedFor(before.score, side)
    const expectedAfter = Math.min(expectedBefore, expectedFor(playedScore, side))
    const expectedSecond = second ? expectedFor(second.score, side) : null
    const gap = expectedSecond === null ? 0 : Math.max(0, expectedBefore - expectedSecond)
    const offered = materialOffered(fenBefore, move)
    const previous = input.moves[index - 1]
    const facts = {
      before: expectedBefore,
      after: expectedAfter,
      second: expectedSecond,
      isEngineChoice,
      settledDepth: before.result?.settledDepth ?? 0,
      offered,
      isRecapture: Boolean(previous && previous.san.includes('x') && previous.uci.slice(2, 4) === move.uci.slice(2, 4)),
      mateBefore: mateFor(before.score, side),
      mateKept: mateFor(playedScore, side) !== null,
    }
    const loss = expectedLoss(facts)
    inTheory = inTheory && (input.isTheory?.(move.fen) ?? false)
    const last = reviewed[index - 1]
    reviewed.push({
      ply: index + 1,
      side,
      san: move.san,
      uci: move.uci,
      fenBefore,
      fenAfter: move.fen,
      score: after.score,
      bestUci: best?.pv[0] ?? null,
      bestSan: best ? (lineToSan(fenBefore, best.pv, 1)[0] ?? null) : null,
      bestLine: best ? lineToSan(fenBefore, best.pv, 8) : [],
      replyLine: after.result ? lineToSan(move.fen, after.result.lines[0]!.pv, 8) : [],
      loss,
      gap: round(gap),
      // A forced move says nothing about the player, so it does not count.
      weight: expectedSecond === null ? 0 : round(moveWeight(expectedBefore, gap)),
      accuracy: round(moveAccuracy(loss)),
      classification: classifyMove(facts),
      isTheory: inTheory,
      isSacrifice: offered >= 2 && expectedAfter >= 0.5,
      missedMateIn: facts.mateBefore !== null && !facts.mateKept ? facts.mateBefore : null,
      missedOpportunity: Boolean(last && last.loss >= 0.1 && loss >= 0.1),
    })
  }
  const accuracyOf = (side: 'w' | 'b') => gameAccuracy(reviewed.filter((move) => move.side === side))
  return {
    id: input.gameId,
    gameId: input.gameId,
    updatedAt: Date.now(),
    engine: input.engineName(),
    preset: input.preset,
    depth,
    methodVersion: METHOD_VERSION,
    startScore: evals[0]!.score,
    whiteAccuracy: accuracyOf('w'),
    blackAccuracy: accuracyOf('b'),
    moves: reviewed,
    critical: criticalMoments(reviewed),
  }
}

const round = (value: number) => Math.round(value * 10_000) / 10_000

/**
 * Pawns given up by a move: what the opponent can now win by force on one square,
 * minus what the move captured, minus what was already lost before the move.
 */
export function materialOffered(fenBefore: string, move: PlayedPly): number {
  const target = new Chess(fenBefore).get(move.uci.slice(2, 4) as never)
  const captured = target ? PIECE_VALUES[target.type]! : 0
  return Math.max(0, biggestThreat(move.fen).gain - captured - alreadyHanging(fenBefore))
}

function alreadyHanging(fen: string): number {
  const fields = fen.split(' ')
  fields[1] = opposite(sideToMove(fen))
  fields[3] = '-'
  try {
    const flipped = new Chess(fields.join(' '))
    // A check cannot be "passed", so there is no meaningful threat to measure.
    return new Chess(fen).inCheck() ? 0 : biggestThreat(flipped.fen()).gain
  } catch {
    return 0
  }
}

/** Plies where the game turned: the largest losses plus hard-to-find moves that worked. */
export function criticalMoments(moves: readonly ReviewedMove[], limit = 6): number[] {
  return moves
    .map((move) => ({
      ply: move.ply,
      size: isError(move.classification) ? move.loss : move.classification === 'brilliant' || move.classification === 'great' ? move.gap * 0.6 + 0.05 : 0,
    }))
    .filter((entry) => entry.size >= 0.08)
    .sort((a, b) => b.size - a.size || a.ply - b.ply)
    .slice(0, limit)
    .map((entry) => entry.ply)
    .sort((a, b) => a - b)
}
