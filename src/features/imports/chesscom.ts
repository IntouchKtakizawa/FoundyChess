import type { Speed } from '@/types'
import { parsePgn } from '@/features/chess/pgn'
import { ImportError, readBody, request } from './http'
import { sideOf } from './lichess'
import type { RemoteGame } from './types'

const HOST = 'https://api.chess.com/pub'

interface ChessComGame {
  url: string
  pgn?: string
  rules: string
  end_time: number
  uuid?: string
  rated?: boolean
  time_class?: string
}

/** Chess.com rates daily games separately and has no classical pool. */
const SPEEDS: Record<string, Speed> = { bullet: 'bullet', blitz: 'blitz', rapid: 'rapid', daily: 'correspondence' }

export interface ArchiveMonth {
  url: string
  label: string
}

const monthName = new Intl.DateTimeFormat('en', { month: 'long', year: 'numeric', timeZone: 'UTC' })

/** A browser cannot tell a blocked request from a lost connection, so both get the way around it. */
async function get(url: string, signal?: AbortSignal, fetcher?: typeof fetch): Promise<Response> {
  try {
    return await request('Chess.com', url, { signal }, fetcher)
  } catch (error) {
    if (!(error instanceof ImportError) || error.code !== 'network') throw error
    throw new ImportError('network', 'Chess.com did not answer. Check your connection, or download your games there and import the PGN file.')
  }
}

/** Monthly archives, newest first. Chess.com asks clients to make requests one at a time. */
export async function fetchArchives(username: string, signal?: AbortSignal, fetcher?: typeof fetch): Promise<ArchiveMonth[]> {
  const response = await get(`${HOST}/player/${encodeURIComponent(username.toLowerCase())}/games/archives`, signal, fetcher)
  if (response.status === 404 || response.status === 410) throw new ImportError('not-found', `Chess.com has no player called "${username}".`)
  if (!response.ok) throw new ImportError('network', `Chess.com answered with an error (${response.status}).`)
  const body = await readBody('Chess.com', signal, () => response.json() as Promise<{ archives?: string[] }>)
  return (body.archives ?? [])
    .flatMap((url) => {
      const match = /\/(\d{4})\/(\d{2})$/.exec(url)
      // Only follow addresses on the documented API host.
      if (!match || !url.startsWith(`${HOST}/player/`)) return []
      return [{ url, label: monthName.format(Date.UTC(Number(match[1]), Number(match[2]) - 1, 1)) }]
    })
    .reverse()
}

export async function fetchArchive(month: ArchiveMonth, username: string, signal?: AbortSignal, fetcher?: typeof fetch): Promise<{ games: RemoteGame[]; skipped: number }> {
  const response = await get(month.url, signal, fetcher)
  if (!response.ok) throw new ImportError('network', `Chess.com answered with an error (${response.status}).`)
  const body = await readBody('Chess.com', signal, () => response.json() as Promise<{ games?: ChessComGame[] }>)
  const games: RemoteGame[] = []
  let skipped = 0
  for (const game of [...(body.games ?? [])].sort((a, b) => b.end_time - a.end_time)) {
    if (game.rules !== 'chess' || !game.pgn) {
      skipped += 1
      continue
    }
    try {
      const tree = parsePgn(game.pgn)
      const { White = 'White', Black = 'Black' } = tree.headers
      games.push({
        source: 'chesscom',
        externalId: game.uuid ?? game.url.split('/').pop()!,
        url: game.url,
        ...(game.rated === undefined ? {} : { rated: game.rated }),
        ...(game.time_class && SPEEDS[game.time_class] ? { speed: SPEEDS[game.time_class] } : {}),
        tree,
        userSide: sideOf(username, White, Black),
      })
    } catch {
      skipped += 1
    }
  }
  return { games, skipped }
}
