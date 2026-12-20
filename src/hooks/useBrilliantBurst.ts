import { useCallback, useEffect, useRef, useState } from 'react'
import { BURST_MS } from '@/components/board/MoveEffects'

const STORAGE_KEY = 'foundychess:celebrated'

function remember(key: string): boolean {
  try {
    const seen = JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? '[]') as string[]
    if (seen.includes(key)) return false
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify([...seen.slice(-199), key]))
  } catch {
    // Without storage the celebration may repeat, which is harmless.
  }
  return true
}

/**
 * Plays once for each brilliant move, the first time it is shown. `key` is null
 * for any other position. Returns 0 while nothing should play.
 */
export function useBrilliantBurst(key: string | null, enabled: boolean) {
  const [burst, setBurst] = useState<{ key: string; run: number } | null>(null)
  const last = useRef<string | null>(null)

  useEffect(() => {
    if (last.current === key) return
    last.current = key
    setBurst(key && enabled && remember(key) ? { key, run: 1 } : null)
  }, [enabled, key])

  // Unmounts the effect when it is over, so that flipping the board cannot restart it.
  useEffect(() => {
    if (!burst) return
    const timer = setTimeout(() => setBurst(null), BURST_MS + 300)
    return () => clearTimeout(timer)
  }, [burst])

  const replay = useCallback(() => {
    if (key) setBurst((value) => ({ key, run: (value?.run ?? 1) + 1 }))
  }, [key])

  return { run: enabled && burst && burst.key === key ? burst.run : 0, replay }
}
