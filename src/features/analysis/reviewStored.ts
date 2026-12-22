import { parsePgn } from '@/features/chess/pgn'
import { mainline } from '@/features/chess/tree'
import { deviceProfile } from '@/features/engine/device'
import { createEngineWorker } from '@/features/engine/service'
import { loadBook } from '@/features/openings/book'
import type { ReviewStored } from './queue'
import { ReviewRunner, type ReviewTask, type RunOptions } from './runner'

/** The one place where reviews run, whoever asks for them. */
const runner = new ReviewRunner(createEngineWorker, deviceProfile().reviewWorkers)

export async function runReview(task: Omit<ReviewTask, 'isTheory'>, options: RunOptions) {
  // Opening names only mark theory. A review is still useful without them.
  const book = await loadBook().catch(() => null)
  return runner.run({ ...task, isTheory: book ? (fen) => book.has(fen) : undefined }, options)
}

export const reviewStored: ReviewStored = async (game, preset, options) => {
  const [root, ...moves] = mainline(parsePgn(game.pgn))
  return runReview({ gameId: game.id, startFen: root!.fen, moves, preset }, options)
}
