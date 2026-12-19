import { request } from '@/features/imports/http'
import { sideToMove } from '@/features/chess/position'
import type { Side } from '@/types'

export type Verdict = 'win' | 'draw' | 'loss'

const WINS = new Set(['win', 'syzygy-win', 'maybe-win'])
const LOSSES = new Set(['loss', 'syzygy-loss', 'maybe-loss'])

/**
 * Exact result of a position with few pieces, from the given side's view. Returns
 * null when the service cannot be reached: the lesson then relies on how the game ends.
 */
export async function tablebaseVerdict(fen: string, side: Side, signal?: AbortSignal, fetcher?: typeof fetch): Promise<Verdict | null> {
  try {
    const response = await request('Lichess', `https://tablebase.lichess.org/standard?${new URLSearchParams({ fen })}`, { signal }, fetcher)
    if (!response.ok) return null
    const { category } = (await response.json()) as { category?: string }
    if (!category || category === 'unknown') return null
    const mover = sideToMove(fen) === side
    if (category === 'cursed-win' || category === 'blessed-loss') return 'draw'
    if (WINS.has(category)) return mover ? 'win' : 'loss'
    if (LOSSES.has(category)) return mover ? 'loss' : 'win'
    return 'draw'
  } catch {
    return null
  }
}
