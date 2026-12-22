import { useCallback, useEffect, useRef, useState } from 'react'
import type { PlayedPly } from '@/features/analysis/review'
import { runReview } from '@/features/analysis/reviewStored'
import { SearchCancelled } from '@/features/engine/client'
import type { ReviewDepth, StoredReview } from '@/types'

/** Runs one review at a time and stops it when the page is left. The review queue waits for it. */
export function useReview() {
  const [work, setWork] = useState<{ gameId: string; progress: number } | null>(null)
  const controller = useRef<AbortController | null>(null)

  useEffect(() => () => controller.current?.abort(), [])

  const run = useCallback(async (gameId: string, startFen: string, moves: readonly PlayedPly[], preset: ReviewDepth): Promise<StoredReview | null> => {
    controller.current?.abort()
    const own = new AbortController()
    controller.current = own
    setWork({ gameId, progress: 0 })
    try {
      return await runReview(
        { gameId, startFen, moves, preset },
        { by: 'user', signal: own.signal, onProgress: (done, total) => !own.signal.aborted && setWork({ gameId, progress: done / total }) },
      )
    } catch (error) {
      if (error instanceof SearchCancelled) return null
      throw error
    } finally {
      if (controller.current === own) {
        controller.current = null
        setWork(null)
      }
    }
  }, [])

  return { work, run, cancel: useCallback(() => controller.current?.abort(), []) }
}
