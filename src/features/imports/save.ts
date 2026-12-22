import { toStoredGame } from '@/features/chess/library'
import { START_FEN } from '@/features/chess/position'
import { mainline } from '@/features/chess/tree'
import { loadBook } from '@/features/openings/book'
import type { Store } from '@/services/store'
import type { StoredGame } from '@/types'
import type { RemoteGame } from './types'

/**
 * Stores games that are not in the library yet. Importing the same game again changes nothing.
 * `ids` holds the library id of every given game, new or not, in the order given.
 */
export async function importGames(store: Store, games: readonly RemoteGame[]): Promise<{ added: StoredGame[]; duplicates: number; ids: string[] }> {
  const book = await loadBook().catch(() => null)
  const known = new Set((await store.load('games')).map((game) => game.id))
  const added: StoredGame[] = []
  const ids: string[] = []
  let duplicates = 0
  for (const remote of games) {
    const fens = mainline(remote.tree).map((node) => node.fen)
    const game = toStoredGame(remote.tree, { ...remote, opening: fens[0] === START_FEN ? book?.classify(fens) : null })
    ids.push(game.id)
    if (known.has(game.id)) {
      duplicates += 1
      continue
    }
    known.add(game.id)
    added.push(game)
  }
  await store.put('games', ...added)
  return { added, duplicates, ids }
}
