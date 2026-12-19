import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { SearchCancelled, type SearchUpdate } from '@/features/engine/client'
import { engine } from '@/features/engine/service'
import { errorMessage } from '@/utils'

export const useEnginePhase = () => useSyncExternalStore(engine.subscribe, engine.getPhase)

export interface LiveAnalysis extends SearchUpdate {
  fen: string
  running: boolean
}

interface LiveOptions {
  fen: string
  enabled: boolean
  depth: number
  seconds: number
  lines: number
  hash: number
}

/** Short pause so that stepping quickly through a game does not start a search per move. */
const DEBOUNCE_MS = 140
/** Engine output can arrive hundreds of times a second. */
const PAINT_MS = 90

export function useLiveAnalysis({ fen, enabled, depth, seconds, lines, hash }: LiveOptions) {
  const [analysis, setAnalysis] = useState<LiveAnalysis | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)
  const lastPaint = useRef(0)

  useEffect(() => {
    setError(null)
    if (!enabled) {
      setAnalysis(null)
      return
    }
    const controller = new AbortController()
    let latest: SearchUpdate | null = null
    let frame: ReturnType<typeof setTimeout> | null = null
    const paint = (running: boolean) => {
      frame = null
      lastPaint.current = performance.now()
      if (latest && !controller.signal.aborted) setAnalysis({ ...latest, fen, running })
    }
    const start = setTimeout(() => {
      engine
        .search(
          { fen, depth, moveTimeMs: seconds ? seconds * 1000 : undefined, lines, hash },
          (update) => {
            latest = update
            frame ??= setTimeout(() => paint(true), Math.max(0, PAINT_MS - (performance.now() - lastPaint.current)))
          },
          controller.signal,
        )
        .then((result) => {
          if (frame) clearTimeout(frame)
          latest = result
          paint(false)
        })
        .catch((reason: unknown) => {
          if (!(reason instanceof SearchCancelled)) setError(errorMessage(reason, 'The engine stopped unexpectedly.'))
        })
    }, DEBOUNCE_MS)
    return () => {
      clearTimeout(start)
      if (frame) clearTimeout(frame)
      controller.abort()
    }
  }, [attempt, depth, enabled, fen, hash, lines, seconds])

  return {
    // Results for a previous position must never be shown for the current one.
    analysis: analysis?.fen === fen ? analysis : null,
    error,
    retry: () => setAttempt((value) => value + 1),
  }
}
