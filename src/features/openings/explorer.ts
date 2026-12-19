import { positionKey } from '@/features/chess/position'
import { parsePgn } from '@/features/chess/pgn'
import { mainline } from '@/features/chess/tree'
import { ImportError, request } from '@/features/imports/http'
import type { GameResult, StoredGame } from '@/types'

export type Dataset = 'masters' | 'lichess' | 'mine'

export const DATASETS: Record<Dataset, { label: string; about: string }> = {
  masters: { label: 'Masters', about: 'Over-the-board games between titled players, from the Lichess masters database.' },
  lichess: { label: 'Lichess players', about: 'Rated online games by players of every level on Lichess. Not master play.' },
  mine: { label: 'My library', about: 'Only the games saved in your library, yours and any others you imported.' },
}

export interface ExplorerMove {
  san: string
  white: number
  draws: number
  black: number
}

export interface ExplorerPosition {
  white: number
  draws: number
  black: number
  moves: ExplorerMove[]
}

export const totalOf = (item: { white: number; draws: number; black: number }) => item.white + item.draws + item.black

const cache = new Map<string, ExplorerPosition>()

/** Live statistics from explorer.lichess.org. The player dataset needs a Lichess sign-in. */
export async function fetchExplorer(dataset: 'masters' | 'lichess', fen: string, token: string | null, signal?: AbortSignal, fetcher?: typeof fetch): Promise<ExplorerPosition> {
  const key = `${dataset}|${fen}`
  const known = cache.get(key)
  if (known) return known
  const query = new URLSearchParams({ fen, moves: '12', topGames: '0' })
  if (dataset === 'lichess') {
    query.set('recentGames', '0')
    query.set('speeds', 'blitz,rapid,classical')
  }
  const response = await request(
    'Lichess',
    `https://explorer.lichess.org/${dataset}?${query}`,
    { signal, headers: token ? { Authorization: `Bearer ${token}` } : {} },
    fetcher,
  )
  if (response.status === 401) throw new ImportError('sign-in', 'Lichess shares this dataset only with signed-in users. Connect Lichess to use it.')
  if (!response.ok) throw new ImportError('network', `The opening database answered with an error (${response.status}).`)
  const body = (await response.json()) as ExplorerPosition
  const result: ExplorerPosition = {
    white: body.white,
    draws: body.draws,
    black: body.black,
    moves: body.moves.map(({ san, white, draws, black }) => ({ san, white, draws, black })),
  }
  cache.set(key, result)
  return result
}

const PLIES = 30

/** Position statistics over the user's own library, built once per set of games. */
export class LibraryIndex {
  private positions = new Map<string, Map<string, ExplorerMove>>()

  add(game: Pick<StoredGame, 'pgn' | 'result'>): void {
    if (game.result === '*') return
    let line
    try {
      line = mainline(parsePgn(game.pgn))
    } catch {
      return
    }
    // A repeated position inside one game must not count the game twice.
    const counted = new Set<string>()
    for (let i = 0; i < Math.min(line.length - 1, PLIES); i += 1) {
      const key = positionKey(line[i]!.fen)
      const { san } = line[i + 1]!
      if (counted.has(key)) continue
      counted.add(key)
      const moves = this.positions.get(key) ?? new Map<string, ExplorerMove>()
      const entry = moves.get(san) ?? { san, white: 0, draws: 0, black: 0 }
      entry[FIELD[game.result]] += 1
      moves.set(san, entry)
      this.positions.set(key, moves)
    }
  }

  lookup(fen: string): ExplorerPosition {
    const moves = [...(this.positions.get(positionKey(fen))?.values() ?? [])].sort((a, b) => totalOf(b) - totalOf(a))
    const sum = (field: 'white' | 'draws' | 'black') => moves.reduce((total, move) => total + move[field], 0)
    return { white: sum('white'), draws: sum('draws'), black: sum('black'), moves }
  }
}

const FIELD: Record<Exclude<GameResult, '*'>, 'white' | 'draws' | 'black'> = { '1-0': 'white', '1/2-1/2': 'draws', '0-1': 'black' }

/** Yields between games so that a large library does not freeze the page. */
export async function buildLibraryIndex(games: readonly StoredGame[], signal: AbortSignal): Promise<LibraryIndex | null> {
  const index = new LibraryIndex()
  let since = performance.now()
  for (const game of games) {
    index.add(game)
    if (performance.now() - since > 12) {
      await new Promise((resolve) => setTimeout(resolve, 0))
      if (signal.aborted) return null
      since = performance.now()
    }
  }
  return index
}
