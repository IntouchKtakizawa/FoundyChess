import { useCallback, useEffect, useRef, useState } from 'react'
import { reviewGame, type PlayedPly } from '@/features/analysis/review'
import { SearchCancelled } from '@/features/engine/client'
import { engine } from '@/features/engine/service'
import { loadBook } from '@/features/openings/book'
import type { ReviewDepth, StoredReview } from '@/types'

/** Runs one review at a time and stops it when the page is left. */
export function useReview() {
  const [progress, setProgress] = useState<number | null>(null)
  const controller = useRef<AbortController | null>(null)

  useEffect(() => () => controller.current?.abort(), [])

  const run = useCallback(async (gameId: string, startFen: string, moves: readonly PlayedPly[], preset: ReviewDepth): Promise<StoredReview | null> => {
    controller.current?.abort()
    const own = new AbortController()
    controller.current = own
    setProgress(0)
    try {
      // Opening names only mark theory. A review is still useful without them.
      const book = await loadBook().catch(() => null)
      return await reviewGame({
        gameId,
        startFen,
        moves,
        preset,
        search: (request, onUpdate, signal) => engine.search(request, onUpdate, signal),
        engineName: () => engine.name,
        isTheory: book ? (fen) => book.has(fen) : undefined,
        onProgress: (done, total) => !own.signal.aborted && setProgress(done / total),
        signal: own.signal,
      })
    } catch (error) {
      if (error instanceof SearchCancelled) return null
      throw error
    } finally {
      if (controller.current === own) {
        controller.current = null
        setProgress(null)
      }
    }
  }, [])

  return { progress, run, cancel: useCallback(() => controller.current?.abort(), []) }
}
