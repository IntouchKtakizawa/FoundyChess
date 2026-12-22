import { isClaimable, positionStatus } from '@/features/chess/position'
import { EngineError, SearchCancelled, type SearchRequest, type SearchResult } from '@/features/engine/client'
import { identify, type PathStep } from '@/features/engine/identity'
import type { Search } from '@/features/engine/pool'
import type { ReviewDepth, ReviewedMove, StoredReview } from '@/types'
import { finalEval, judgeMove, round, type PlayedPly, type PositionEval } from './judge'
import { gameAccuracy, isError, METHOD_VERSION, moveAccuracy, moveWeight } from './method'
import { REVIEW_PRESETS } from './presets'

export type { PlayedPly } from './judge'
export { REVIEW_PRESETS } from './presets'

export interface ReviewInput {
  gameId: string
  startFen: string
  moves: readonly PlayedPly[]
  preset: ReviewDepth
  /** One search function per engine. They share the work, and their number never changes the result. */
  search: Search | readonly Search[]
  engineName: () => string
  isTheory?: (fen: string) => boolean
  /**
   * Finished evaluations by position. Pass the same array again to go on with an interrupted
   * review of the same game at the same depth. Only complete stretches are used.
   */
  found?: (PositionEval | undefined)[]
  onProgress?: (done: number, total: number) => void
  signal?: AbortSignal
}

/** Failed stretches that are repeated in one review, on a new engine, before the review fails. */
const RETRIES = 1

/**
 * Positions in a row that one engine searches with the same hash table. What it learns in one
 * position helps in the next, which saves work and steadies the evaluations. Part of the method:
 * another length gives slightly different numbers.
 */
export const STRETCH = 8

/**
 * Evaluates every position at a fixed depth and turns the results into a review.
 *
 * The game is cut into stretches of fixed length. Each is searched from its first position to its
 * last by one engine with one thread, which starts with a cleared hash table. The result then
 * does not depend on which engine takes which stretch, or on what it did before: the same game,
 * preset and engine version always give the same numbers, on one engine or on four.
 */
export async function reviewGame(input: ReviewInput): Promise<StoredReview> {
  const { startFen, moves, preset, search, signal, found = [] } = input
  const { depth } = REVIEW_PRESETS[preset]
  const path: PathStep[] = [{ fen: startFen, uci: '', san: '' }, ...moves]
  const total = path.length
  // A stretch that was interrupted starts again, because its hash table is gone.
  const todo: number[][] = []
  for (let start = 0; start < total; start += STRETCH) {
    const stretch = [...path.keys()].slice(start, start + STRETCH)
    if (stretch.some((index) => !found[index])) todo.push(stretch)
  }
  let done = total - todo.flat().length
  let retries = RETRIES
  let failure: { error: unknown } | null = null
  const stop = new AbortController()
  const abort = () => stop.abort()
  signal?.addEventListener('abort', abort, { once: true })
  if (signal?.aborted) abort()

  const counted = new Map<readonly number[], number>()
  const searchStretch = async (stretch: readonly number[], run: Search) => {
    let fresh = true
    for (const [step, index] of stretch.entries()) {
      if (stop.signal.aborted) return
      found[index] = await evaluate(path.slice(0, index + 1), index === total - 1, (request) => {
        const newGame = fresh
        fresh = false
        return run({ ...request, depth, lines: 2, hash: 16, newGame }, undefined, stop.signal)
      })
      // Positions of a repeated stretch were counted the first time.
      if (step < (counted.get(stretch) ?? 0)) continue
      counted.set(stretch, step + 1)
      done += 1
      if (!stop.signal.aborted) input.onProgress?.(done, total)
    }
  }
  const work = async (run: Search) => {
    try {
      while (!stop.signal.aborted && todo.length) {
        const stretch = todo.shift()!
        await searchStretch(stretch, run).catch((error: unknown) => {
          if (!(error instanceof EngineError) || retries < 1) throw error
          retries -= 1
          return searchStretch(stretch, run)
        })
      }
    } catch (error) {
      // The first failure is the real one. The searches it stops only report that they were stopped.
      failure ??= { error }
      abort()
    }
  }

  if (!stop.signal.aborted) input.onProgress?.(done, total)
  try {
    await Promise.all((typeof search === 'function' ? [search] : search).map(work))
  } finally {
    signal?.removeEventListener('abort', abort)
  }
  if (signal?.aborted) throw new SearchCancelled()
  if (failure) throw (failure as { error: unknown }).error
  return assembleReview(input, depth, path, found as PositionEval[])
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
