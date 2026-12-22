import { parsePgn } from '@/features/chess/pgn'
import type { Side, Speed } from '@/types'
import { slicer } from '@/features/games/slices'
import { ImportError, readBody, request, requestWith, serverError } from './http'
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
  rated?: boolean
  createdAt?: number
  lastMoveAt?: number
  players: { white: LichessPlayer; black: LichessPlayer }
  pgn?: string
}

const SPEEDS: Record<string, Speed> = { ultraBullet: 'bullet', bullet: 'bullet', blitz: 'blitz', rapid: 'rapid', classical: 'classical', correspondence: 'correspondence' }

/** Pages of lichess.org whose names have the length of a game id. */
const PAGES = new Set(['training', 'analysis', 'practice', 'streamer', 'variants'])

/** Reads a game id from a link, an id, or a full player id of 12 characters. */
export function lichessGameId(input: string): string | null {
  const text = input.trim()
  const link = /^(?:https?:\/\/)?(?:www\.)?lichess\.org\/(?:game\/export\/|embed\/(?:game\/)?|game\/)?([A-Za-z0-9]{8})(?:[A-Za-z0-9]{4})?(?:[/?#].*)?$/.exec(text)
  if (link) return PAGES.has(link[1]!) ? null : link[1]!
  return /^[A-Za-z0-9]{8}([A-Za-z0-9]{4})?$/.test(text) ? text.slice(0, 8) : null
}

const SIGN_IN_AGAIN = () => new ImportError('sign-in', 'Lichess no longer accepts the stored sign-in. Connect Lichess again.')

const auth = (token: string | null): Record<string, string> => (token ? { Authorization: `Bearer ${token}` } : {})

export async function fetchLichessGame(id: string, token: string | null, signal?: AbortSignal, fetcher?: typeof fetch): Promise<RemoteGame> {
  const response = await request('Lichess', `${HOST}/game/export/${id}?clocks=true&evals=false`, { headers: { Accept: 'application/x-chess-pgn', ...auth(token) }, signal }, fetcher)
  if (response.status === 404) throw new ImportError('not-found', 'Lichess has no public game with this link. Check it, or export the game on Lichess and import the PGN.')
  if (response.status === 401) throw SIGN_IN_AGAIN()
  if (!response.ok) throw serverError('Lichess', response.status)
  return fromPgn(await readBody('Lichess', signal, () => response.text()), id, null)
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

/** Lichess usernames hold letters, digits, hyphens and underscores; anything else never reaches the address. */
function userPath(username: string): string {
  if (!/^[\w-]+$/.test(username)) throw new ImportError('not-found', `Lichess has no player called "${username}".`)
  return username
}

const RATED_SPEEDS = ['bullet', 'blitz', 'rapid', 'classical', 'correspondence'] as const

export interface LichessRating {
  speed: (typeof RATED_SPEEDS)[number]
  rating: number
  games: number
  /** Too few recent games for Lichess to be sure of the number. */
  provisional: boolean
}

export interface LichessProfile {
  username: string
  title?: string
  /** The account was closed. Lichess then lists neither ratings nor games. */
  closed?: boolean
  ratings: LichessRating[]
}

/** A player's public profile and current ratings. */
export async function fetchLichessProfile(username: string, options: { token: string | null; signal?: AbortSignal; fetcher?: typeof fetch }): Promise<LichessProfile> {
  const { token, signal, fetcher } = options
  const response = await request('Lichess', `${HOST}/api/user/${userPath(username)}`, { headers: { Accept: 'application/json', ...auth(token) }, signal }, fetcher)
  if (response.status === 404) throw new ImportError('not-found', `Lichess has no player called "${username}".`)
  if (response.status === 401) throw SIGN_IN_AGAIN()
  if (!response.ok) throw serverError('Lichess', response.status)
  const body = await readBody('Lichess', signal, () => response.json() as Promise<{ username?: string; disabled?: boolean; title?: string; perfs?: Record<string, { games?: number; rating?: number; prov?: boolean } | undefined> }>)
  return {
    username: body.username ?? username,
    ...(body.title ? { title: body.title } : {}),
    ...(body.disabled ? { closed: true } : {}),
    // A speed never played still carries a placeholder rating, so it is left out.
    ratings: RATED_SPEEDS.flatMap((speed) => {
      const perf = body.perfs?.[speed]
      return perf?.games && perf.rating ? [{ speed, rating: perf.rating, games: perf.games, provisional: Boolean(perf.prov) }] : []
    }),
  }
}

/** The earliest time the games export accepts for `since` and `until`. */
export const LICHESS_EPOCH = 1356998400070

/** Speeds the export can filter by. Lichess counts ultrabullet apart; here it is bullet. */
const PERF_TYPES: Partial<Record<Speed, string>> = {
  bullet: 'ultraBullet,bullet',
  blitz: 'blitz',
  rapid: 'rapid',
  classical: 'classical',
  correspondence: 'correspondence',
}
export const LICHESS_SPEEDS = Object.keys(PERF_TYPES) as Speed[]

/** Filters the games export applies itself. It has none for the result. */
export interface LichessFilters {
  speed?: Speed
  rated?: boolean
  side?: Side
  since?: number
  until?: number
}

export interface LichessPage {
  games: RemoteGame[]
  skipped: number
  /** Where the next page starts: pass as `before` (newest first) or `filters.since` (oldest first). Null when there is none. */
  next: number | null
}

/** Part of a page that is still arriving. `next` lets a page that broke off be continued. */
export type LichessPart = LichessPage

export interface LichessOptions {
  max: number
  token: string | null
  filters?: LichessFilters
  before?: number
  oldestFirst?: boolean
  /** Leaves out games whose last move was made before this time. */
  endedAfter?: number
  /** Called with the games of each piece of the reply, as soon as they are read. */
  onPart?: (part: LichessPart) => void
  signal?: AbortSignal
  fetcher?: typeof fetch
}

/** Lines of a reply as they arrive. */
async function* linesOf(response: Response, alive: () => void): AsyncGenerator<string> {
  const reader = response.body?.getReader()
  if (!reader) return
  const decoder = new TextDecoder()
  let rest = ''
  for (;;) {
    const { done, value } = await reader.read()
    alive()
    const parts = (rest + decoder.decode(value, { stream: !done })).split('\n')
    rest = done ? '' : parts.pop()!
    yield* parts
    if (done) return
  }
}

/** How often games are handed over while a page is arriving. */
const PART_EVERY = 300

/**
 * Games of a user, newest first unless asked otherwise. Lichess has been answering requests without
 * a sign-in with "404 not found", so a refusal without a token is reported as that and not as
 * "no such player".
 */
export async function fetchLichessGames(username: string, options: LichessOptions): Promise<LichessPage> {
  const { max, token, filters = {}, before, oldestFirst = false, endedAfter = 0, onPart, signal, fetcher } = options
  const query = new URLSearchParams({ max: String(max), pgnInJson: 'true', clocks: 'true', opening: 'true', sort: oldestFirst ? 'dateAsc' : 'dateDesc' })
  const perfType = filters.speed && PERF_TYPES[filters.speed]
  if (perfType) query.set('perfType', perfType)
  if (filters.rated !== undefined) query.set('rated', String(filters.rated))
  if (filters.side) query.set('color', filters.side === 'w' ? 'white' : 'black')
  const until = Math.min(filters.until ?? Infinity, before ?? Infinity)
  if (filters.since !== undefined) query.set('since', String(Math.max(LICHESS_EPOCH, filters.since)))
  if (until !== Infinity) query.set('until', String(Math.max(LICHESS_EPOCH, until)))
  const address = `${HOST}/api/games/user/${userPath(username)}?${query}`

  return requestWith(
    'Lichess',
    address,
    { headers: { Accept: 'application/x-ndjson', ...auth(token) }, signal },
    async (response, alive) => {
      if (response.status === 401 && token) throw SIGN_IN_AGAIN()
      if (response.status === 401 || (response.status === 404 && !token)) {
        throw new ImportError('sign-in', 'Lichess did not list these games without sign-in. Connect Lichess and try again, or import a single game by its link.')
      }
      if (response.status === 404) throw new ImportError('not-found', `Lichess has no player called "${username}".`)
      if (!response.ok) throw serverError('Lichess', response.status)

      const games: RemoteGame[] = []
      let skipped = 0
      let rows = 0
      let edge: number | undefined
      const cursor = () => (edge === undefined ? null : oldestFirst ? edge + 1 : edge > LICHESS_EPOCH ? edge - 1 : null)
      let handed = { games: 0, skipped: 0, at: performance.now() }
      const handOver = () => {
        if (games.length === handed.games && skipped === handed.skipped) return
        onPart?.({ games: games.slice(handed.games), skipped: skipped - handed.skipped, next: cursor() })
        handed = { games: games.length, skipped, at: performance.now() }
      }
      const slice = slicer()
      try {
        for await (const line of linesOf(response, alive)) {
          if (!line.trim()) continue
          rows += 1
          try {
            const game = JSON.parse(line) as LichessGame
            // Every row moves the cursor, also one that is left out.
            if (game.createdAt) edge = game.createdAt
            if (game.lastMoveAt !== undefined && game.lastMoveAt < endedAfter) continue
            if (!game.pgn || (game.variant !== 'standard' && game.variant !== 'fromPosition')) skipped += 1
            else {
              const speed = SPEEDS[game.speed]
              games.push({ ...fromPgn(game.pgn, game.id, username), ...(game.rated === undefined ? {} : { rated: game.rated }), ...(speed ? { speed } : {}) })
            }
          } catch {
            skipped += 1
          }
          if (performance.now() - handed.at > PART_EVERY) handOver()
          await slice()
          if (signal?.aborted) throw signal.reason
        }
      } catch (error) {
        if (signal?.aborted) throw error
        handOver()
        throw new ImportError('network', games.length ? 'The connection to Lichess broke off. The games that arrived are kept.' : 'Lichess sent an incomplete reply. Try again.')
      }
      handOver()
      return { games, skipped, next: rows >= max ? cursor() : null }
    },
    fetcher,
  )
}
