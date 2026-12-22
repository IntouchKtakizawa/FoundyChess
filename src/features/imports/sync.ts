import { ownName } from '@/features/games/view'
import type { Store } from '@/services/store'
import type { StoredGame } from '@/types'
import type { Platform } from './accounts'
import { fetchArchives, monthEnd, readArchive } from './chesscom'
import { fetchLichessGames } from './lichess'
import { importGames } from './save'
import type { RemoteGame } from './types'

/** Games asked for in one request, and requests made for one click at most. */
const PAGE = 100
const MAX_PAGES = 20
/** How long before the newest stored game a correspondence game may have started and still be found. */
const CORRESPONDENCE_MS = 180 * 24 * 60 * 60 * 1000

export interface SyncReport {
  added: number
  /** False when there is more to get: the limit of one run was reached. */
  complete: boolean
}

export interface SyncOptions {
  token?: string | null
  signal?: AbortSignal
  /** New games stored so far. They are in the library by then. */
  onProgress?: (added: number) => void
}

/**
 * Time of the newest stored game this player's account was seen in. A game of others, or one opened
 * by its link, says nothing about which games of the player are already here.
 */
export function newestOf(games: readonly StoredGame[], source: Platform, username: string): number | null {
  const name = username.toLowerCase()
  let newest: number | null = null
  for (const game of games) {
    if (game.source !== source || !game.playedAt || ownName(game)?.toLowerCase() !== name) continue
    if (newest === null || game.playedAt > newest) newest = game.playedAt
  }
  return newest
}

/** Stores games in the order they arrive, one batch after the other. */
function saver(store: Store, onProgress?: (added: number) => void) {
  let added = 0
  let queue = Promise.resolve()
  return {
    push(games: readonly RemoteGame[]) {
      if (!games.length) return
      queue = queue.then(async () => {
        added += (await importGames(store, games)).added.length
        onProgress?.(added)
      })
      // Awaited in finish(). Without this a failure in between would be reported as unhandled.
      queue.catch(() => {})
    },
    async finish() {
      await queue
      return added
    },
  }
}

/**
 * Gets the Lichess games played since the newest stored one, oldest first. In that order a sync that is
 * cancelled or cut off leaves no gap: the next one goes on from the last game that was stored. Without
 * any stored game it gets the newest page only, not the whole history.
 */
export async function syncLichess(store: Store, username: string, { token = null, signal, onProgress }: SyncOptions = {}): Promise<SyncReport> {
  const newest = newestOf(await store.load('games'), 'lichess', username)
  const save = saver(store, onProgress)
  const onPart = (part: { games: readonly RemoteGame[] }) => save.push(part.games)
  let complete = true
  try {
    if (newest === null) await fetchLichessGames(username, { max: PAGE, token, signal, onPart })
    else {
      let since: number | null = newest
      for (let page = 0; since !== null; page += 1) {
        if (page === MAX_PAGES) {
          complete = false
          break
        }
        const { next } = await fetchLichessGames(username, { max: PAGE, token, signal, onPart, oldestFirst: true, filters: { since } })
        since = next !== null && next > since ? next : null
      }
      // Lichess sorts by the start, so a correspondence game that ended lately can lie before the newest stored one.
      if (complete) {
        const filters = { speed: 'correspondence' as const, since: newest - CORRESPONDENCE_MS, until: newest }
        await fetchLichessGames(username, { max: PAGE, token, signal, onPart, endedAfter: newest, filters })
      }
    }
  } finally {
    await save.finish()
  }
  return { added: await save.finish(), complete }
}

/** The same for Chess.com, which hands out whole months: from the month of the newest stored game on, or only the latest. */
export async function syncChessCom(store: Store, username: string, { signal, onProgress }: SyncOptions = {}): Promise<SyncReport> {
  const newest = newestOf(await store.load('games'), 'chesscom', username)
  const save = saver(store, onProgress)
  const months = await fetchArchives(username, signal)
  const wanted = newest === null ? months.slice(0, 1) : months.filter((month) => monthEnd(month) > newest).reverse()
  try {
    // Within a month the newest game comes first; turned round, so that a stop leaves no gap either.
    for (const month of wanted) save.push([...(await readArchive(month, username, signal)).games].reverse())
  } finally {
    await save.finish()
  }
  return { added: await save.finish(), complete: true }
}
