import { useEffect, useMemo, useState } from 'react'
import { gameClocks, hasClocks, readClocks, type GameClocks } from '@/features/stats/time'
import type { StoredGame } from '@/types'

/** Clock records for a set of games. Null while they are read, which happens in small steps and once per game. */
export function useGameClocks(games: readonly StoredGame[]): { clocks: GameClocks[] | null; done: number } {
  const ready = useMemo(() => (games.every(hasClocks) ? games.map(gameClocks) : null), [games])
  const [read, setRead] = useState<{ games: readonly StoredGame[]; clocks: GameClocks[] } | null>(null)
  const [done, setDone] = useState(0)
  useEffect(() => {
    if (ready) return
    const stop = new AbortController()
    setDone(0)
    void readClocks(games, stop.signal, setDone).then((clocks) => clocks && !stop.signal.aborted && setRead({ games, clocks }))
    return () => stop.abort()
  }, [games, ready])
  return { clocks: ready ?? (read?.games === games ? read.clocks : null), done }
}
