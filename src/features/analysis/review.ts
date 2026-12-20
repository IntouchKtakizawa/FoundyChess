import { isClaimable, positionStatus } from '@/features/chess/position'
import { SearchCancelled, type SearchRequest, type SearchResult, type SearchUpdate } from '@/features/engine/client'
import { identify, type PathStep } from '@/features/engine/identity'
import type { ReviewDepth, ReviewedMove, StoredReview } from '@/types'
import { finalEval, judgeMove, round, type PlayedPly, type PositionEval } from './judge'
import { gameAccuracy, isError, METHOD_VERSION, moveAccuracy, moveWeight } from './method'

export type { PlayedPly } from './judge'

export const REVIEW_PRESETS: Record<ReviewDepth, { label: string; depth: number; hint: string }> = {
  quick: { label: 'Quick', depth: 10, hint: 'Depth 10. Finds clear mistakes.' },
  standard: { label: 'Standard', depth: 13, hint: 'Depth 13. A good balance.' },
  deep: { label: 'Deep', depth: 16, hint: 'Depth 16. Slower, most reliable.' },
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
  const path: PathStep[] = [{ fen: startFen, uci: '', san: '' }, ...moves]
  const evals: PositionEval[] = []
  for (const index of path.keys()) {
    if (signal?.aborted) throw new SearchCancelled()
    input.onProgress?.(index, path.length)
    const sofar = path.slice(0, index + 1)
    evals.push(await evaluate(sofar, index === path.length - 1, (request) => search({ ...request, depth, lines: 2, hash: 16, newGame: index === 0 }, undefined, signal)))
  }
  input.onProgress?.(path.length, path.length)
  return assembleReview(input, depth, path, evals)
}

async function evaluate(path: readonly PathStep[], isLast: boolean, run: (request: SearchRequest) => Promise<SearchResult>): Promise<PositionEval> {
  const status = positionStatus(path.map((step) => step.fen))
  // An unclaimed draw is not the end: what the players did next still has to be judged.
  if (status.over && (isLast || !isClaimable(status))) return finalEval(status)
  const { fen, history } = identify(path)
  const result = await run({ fen, history })
  const first = result.lines[0]
  if (!first) throw new Error(`Stockfish gave no evaluation for ${fen}`)
  return { score: first.score, lines: result.lines, depth: result.depth, settledDepth: result.settledDepth }
}

function assembleReview(input: ReviewInput, depth: number, path: readonly PathStep[], evals: readonly PositionEval[]): StoredReview {
  const reviewed: ReviewedMove[] = []
  let inTheory = true
  for (const [index, move] of input.moves.entries()) {
    inTheory = inTheory && (input.isTheory?.(move.fen) ?? false)
    const { judgement } = judgeMove({
      fenBefore: path[index]!.fen,
      move,
      previous: input.moves[index - 1],
      before: evals[index]!,
      after: evals[index + 1]!,
      beforeOpponent: evals[index - 1]?.score,
      isTheory: inTheory,
    })
    reviewed.push({
      ...judgement,
      ply: index + 1,
      // A forced move says nothing about the player, so it does not count.
      weight: judgement.forced ? 0 : round(moveWeight(judgement.expectedBefore!, judgement.gap)),
      accuracy: round(moveAccuracy(judgement.loss)),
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
