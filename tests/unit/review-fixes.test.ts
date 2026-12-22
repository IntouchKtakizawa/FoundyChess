import { describe, expect, it, vi } from 'vitest'
import { toStoredGame } from '@/features/chess/library'
import { parsePgn } from '@/features/chess/pgn'
import { fetchArchive } from '@/features/imports/chesscom'
import { summarisePlayer } from '@/features/games/view'
import type { StoredGame } from '@/types'

const pgn = (extra: string) => `[White "Anna"]\n[Black "Ben"]\n[Result "1-0"]\n${extra}\n\n1. e4 e5 1-0`

async function chesscomSpeed(timeControl: string, timeClass: string) {
  const body = { games: [{ url: 'https://www.chess.com/game/live/1', uuid: 'a', rules: 'chess', end_time: 1, time_class: timeClass, pgn: pgn(`[TimeControl "${timeControl}"]`) }] }
  const fetcher = vi.fn(async () => new Response(JSON.stringify(body))) as unknown as typeof fetch
  const { games } = await fetchArchive({ url: 'https://api.chess.com/pub/player/anna/games/2026/01', label: 'January 2026' }, 'anna', undefined, fetcher)
  return toStoredGame(games[0]!.tree, { ...games[0]! }).speed
}

describe('rating pools', () => {
  it("uses Chess.com's time class rather than a guess from the clock", async () => {
    expect(await chesscomSpeed('1800', 'rapid')).toBe('rapid')
    expect(await chesscomSpeed('300+5', 'blitz')).toBe('blitz')
    expect(await chesscomSpeed('1/86400', 'daily')).toBe('correspondence')
  })

  it('keeps sites apart and gives PGN files no rating pool', () => {
    const game = (source: StoredGame['source'], rating: number): StoredGame => ({
      ...toStoredGame(parsePgn(pgn('[TimeControl "300"]')), { source, id: `${source}-${rating}`, userSide: 'w' }),
      whiteRating: rating,
    })
    const pools = summarisePlayer([game('lichess', 1500), game('chesscom', 900), game('pgn', 1850)]).ratings
    expect(pools.map((pool) => `${pool.source}:${pool.rating}`).sort()).toEqual(['chesscom:900', 'lichess:1500'])
  })
})

describe('undated games', () => {
  it('stay undated when imported from a PGN', () => {
    expect(toStoredGame(parsePgn(pgn('')), { source: 'pgn' }).playedAt).toBe(0)
  })
})
