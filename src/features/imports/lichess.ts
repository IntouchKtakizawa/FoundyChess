import { parsePgn } from '@/features/chess/pgn'
import type { Side } from '@/types'
import { ImportError, request } from './http'
import type { RemoteGame } from './types'

const HOST = 'https://lichess.org'

interface LichessPlayer {
  user?: { name: string }
  rating?: number
  aiLevel?: number
}
interface LichessGame {
  id: string
  variant: string
  speed: string
  createdAt: number
  players: { white: LichessPlayer; black: LichessPlayer }
  pgn?: string
}

/** Pages of lichess.org whose names have the length of a game id. */
const PAGES = new Set(['training', 'analysis', 'practice', 'streamer', 'variants'])

/** Reads a game id from a link, an id, or a full player id of 12 characters. */
export function lichessGameId(input: string): string | null {
  const text = input.trim()
  const link = /^(?:https?:\/\/)?(?:www\.)?lichess\.org\/(?:game\/export\/|embed\/(?:game\/)?|game\/)?([A-Za-z0-9]{8})(?:[A-Za-z0-9]{4})?(?:[/?#].*)?$/.exec(text)
  if (link) return PAGES.has(link[1]!) ? null : link[1]!
  return /^[A-Za-z0-9]{8}([A-Za-z0-9]{4})?$/.test(text) ? text.slice(0, 8) : null
}

const auth = (token: string | null): Record<string, string> => (token ? { Authorization: `Bearer ${token}` } : {})

export async function fetchLichessGame(id: string, token: string | null, signal?: AbortSignal, fetcher?: typeof fetch): Promise<RemoteGame> {
  const response = await request('Lichess', `${HOST}/game/export/${id}?clocks=true&evals=false`, { headers: { Accept: 'application/x-chess-pgn', ...auth(token) }, signal }, fetcher)
  if (response.status === 404) throw new ImportError('not-found', 'Lichess has no game with this link.')
  if (!response.ok) throw new ImportError('network', `Lichess answered with an error (${response.status}).`)
  return fromPgn(await response.text(), id, null)
}

function fromPgn(pgn: string, id: string, username: string | null): RemoteGame {
  const tree = parsePgn(pgn)
  const { White = 'White', Black = 'Black' } = tree.headers
  return { source: 'lichess', externalId: id, url: `${HOST}/${id}`, tree, userSide: sideOf(username, White, Black) }
}

export function sideOf(username: string | null, white: string, black: string): Side | null {
  if (!username) return null
  const name = username.toLowerCase()
  return white.toLowerCase() === name ? 'w' : black.toLowerCase() === name ? 'b' : null
}

/**
 * Recent games of a user. Lichess documents this endpoint as requiring sign-in and
 * answers anonymous requests with 404, so a missing token is reported as that and
 * not as "no such player".
 */
export async function fetchLichessGames(username: string, options: { max: number; token: string | null; signal?: AbortSignal; fetcher?: typeof fetch }): Promise<{ games: RemoteGame[]; skipped: number }> {
  const { max, token, signal, fetcher } = options
  const query = new URLSearchParams({ max: String(max), pgnInJson: 'true', clocks: 'true', opening: 'true' })
  const response = await request(
    'Lichess',
    `${HOST}/api/games/user/${encodeURIComponent(username)}?${query}`,
    { headers: { Accept: 'application/x-ndjson', ...auth(token) }, signal },
    fetcher,
  )
  if (response.status === 401 || (response.status === 404 && !token)) {
    throw new ImportError('sign-in', 'Lichess only lists a player\'s games to signed-in users. Connect Lichess, or import a single game by its link.')
  }
  if (response.status === 404) throw new ImportError('not-found', `Lichess has no player called "${username}".`)
  if (!response.ok) throw new ImportError('network', `Lichess answered with an error (${response.status}).`)
  const games: RemoteGame[] = []
  let skipped = 0
  for (const line of (await response.text()).split('\n')) {
    if (!line.trim()) continue
    try {
      const game = JSON.parse(line) as LichessGame
      if (!game.pgn || (game.variant !== 'standard' && game.variant !== 'fromPosition')) {
        skipped += 1
        continue
      }
      games.push(fromPgn(game.pgn, game.id, username))
    } catch {
      skipped += 1
    }
  }
  return { games, skipped }
}
