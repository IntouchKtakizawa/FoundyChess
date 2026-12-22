import type { OpeningName, GameSource, Side, Speed, StoredGame } from '@/types'
import { stableHash } from '@/utils'
import { headerResult, toPgn } from './pgn'
import { mainline, type GameTree } from './tree'

/**
 * Speed from a PGN TimeControl tag ("300+3", "1/86400", "-"). Uses the common
 * estimate of base time plus 40 increments.
 */
export function speedOf(timeControl: string | undefined): Speed {
  if (!timeControl || timeControl === '-' || timeControl === '?') return 'untimed'
  // "1/259200" is days per move. "40/5400:1800" is a control over the board, judged by the time for the first 40 moves.
  const match = /^(?:(\d+)\/)?(\d+)(?:\+(\d+(?:\.\d+)?))?(?::.+)?$/.exec(timeControl)
  if (!match) return 'untimed'
  const moves = match[1] === undefined ? null : Number(match[1])
  if (moves !== null && moves <= 1) return 'correspondence'
  const estimate = Number(match[2]) * (moves === null ? 1 : 40 / moves) + 40 * Number(match[3] ?? 0)
  if (estimate < 180) return 'bullet'
  if (estimate < 480) return 'blitz'
  if (estimate < 1500) return 'rapid'
  return 'classical'
}

export const SPEED_LABELS: Record<Speed, string> = {
  bullet: 'Bullet',
  blitz: 'Blitz',
  rapid: 'Rapid',
  classical: 'Classical',
  correspondence: 'Correspondence',
  untimed: 'Untimed',
}

export const SOURCE_LABELS: Record<GameSource, string> = {
  lichess: 'Lichess',
  chesscom: 'Chess.com',
  pgn: 'PGN',
  local: 'Two players',
  computer: 'Computer',
}

/** Formats "300+3" as "5+3". Unusual tags are shown unchanged. */
export function formatTimeControl(timeControl: string | undefined): string {
  const match = /^(\d+)(?:\+(\d+))?$/.exec(timeControl ?? '')
  if (!match) return timeControl && timeControl !== '-' && timeControl !== '?' ? timeControl : 'No clock'
  const minutes = Number(match[1]) / 60
  return `${Number.isInteger(minutes) ? minutes : minutes.toFixed(1)}+${match[2] ?? 0}`
}

/** Time of play from PGN tags. Returns NaN when the date is missing or incomplete. */
export function playedAt(headers: Record<string, string>): number {
  const date = /^(\d{4})\.(\d{2})\.(\d{2})$/.exec(headers.UTCDate ?? headers.Date ?? '')
  if (!date) return Number.NaN
  const time = /^(\d{2}):(\d{2}):(\d{2})$/.exec(headers.UTCTime ?? '')
  return Date.UTC(Number(date[1]), Number(date[2]) - 1, Number(date[3]), Number(time?.[1] ?? 12), Number(time?.[2] ?? 0), Number(time?.[3] ?? 0))
}

const rating = (value: string | undefined) => {
  const number = Number(value)
  return Number.isInteger(number) && number > 0 ? number : undefined
}

export interface GameDetails {
  source: GameSource
  id?: string
  externalId?: string
  url?: string
  speed?: Speed
  rated?: boolean
  userSide?: Side | null
  opening?: OpeningName | null
  now?: number
}

export function toStoredGame(tree: GameTree, details: GameDetails): StoredGame {
  const { headers } = tree
  const now = details.now ?? Date.now()
  const line = mainline(tree)
  const played = playedAt(headers)
  const pgn = toPgn(tree)
  const game: StoredGame = {
    // The same game imported twice gets the same id, so it is stored once.
    id:
      details.id ??
      (details.externalId
        ? `${details.source}-${details.externalId}`
        : `pgn-${stableHash([line[0]!.fen, headers.White, headers.Black, headers.Date, headers.Round, ...line.map((node) => node.uci)].join('|'))}`),
    updatedAt: now,
    source: details.source,
    pgn,
    white: headers.White && headers.White !== '?' ? headers.White : 'White',
    black: headers.Black && headers.Black !== '?' ? headers.Black : 'Black',
    result: headerResult(headers),
    // An undated PGN stays undated rather than looking as if it was played today.
    playedAt: Number.isFinite(played) ? played : details.source === 'pgn' ? 0 : now,
    speed: details.speed ?? speedOf(headers.TimeControl),
    userSide: details.userSide ?? null,
    plies: line.length - 1,
  }
  if (details.externalId) game.externalId = details.externalId
  if (details.url) game.url = details.url
  if (headers.TimeControl) game.timeControl = headers.TimeControl
  const whiteRating = rating(headers.WhiteElo)
  const blackRating = rating(headers.BlackElo)
  if (whiteRating) game.whiteRating = whiteRating
  if (blackRating) game.blackRating = blackRating
  if (details.rated !== undefined) game.rated = details.rated
  if (details.opening) game.opening = details.opening
  return game
}

export function userResult(game: StoredGame): 'win' | 'draw' | 'loss' | null {
  if (!game.userSide || game.result === '*') return null
  if (game.result === '1/2-1/2') return 'draw'
  return (game.result === '1-0') === (game.userSide === 'w') ? 'win' : 'loss'
}
