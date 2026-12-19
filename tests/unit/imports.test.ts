import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fetchArchive, fetchArchives } from '@/features/imports/chesscom'
import { fetchLichessGame, fetchLichessGames, lichessGameId, sideOf } from '@/features/imports/lichess'
import { authorizeUrl, challengeFor, completeLichessSignIn, disconnectLichess, lichessToken } from '@/features/imports/lichessAuth'
import { importGames } from '@/features/imports/save'
import { parsePgn } from '@/features/chess/pgn'
import { freshStore, respond } from '../helpers'

const pgn = (white = 'Anna', black = 'Ben') => `[White "${white}"]\n[Black "${black}"]\n[Result "1-0"]\n[UTCDate "2026.01.02"]\n[TimeControl "300+3"]\n\n1. e4 e5 2. Nf3 1-0`
const fake = (...responses: (Response | Error)[]) => {
  const calls: [string, RequestInit | undefined][] = []
  const fetcher = vi.fn(async (url: string, init?: RequestInit) => {
    calls.push([url, init])
    const next = responses.shift()!
    if (next instanceof Error) throw next
    return next
  })
  return { fetcher: fetcher as unknown as typeof fetch, calls }
}

describe('Lichess', () => {
  it('reads game ids from the links people paste', () => {
    for (const text of ['https://lichess.org/787zsVup', 'lichess.org/787zsVup/black#12', 'https://lichess.org/787zsVupAbCd', '787zsVup']) expect(lichessGameId(text), text).toBe('787zsVup')
    for (const text of ['https://lichess.org/training', 'https://example.com/787zsVup', '']) expect(lichessGameId(text), text).toBeNull()
  })

  it('imports one game', async () => {
    const { fetcher, calls } = fake(respond(pgn()))
    const game = await fetchLichessGame('787zsVup', null, undefined, fetcher)
    expect(game).toMatchObject({ source: 'lichess', externalId: '787zsVup', url: 'https://lichess.org/787zsVup' })
    expect(calls[0]![0]).toContain('https://lichess.org/game/export/787zsVup')
  })

  it('lists games, finds the user’s side and leaves variants out', async () => {
    const lines = [
      { id: 'aaaaaaaa', variant: 'standard', pgn: pgn('Anna', 'Ben') },
      { id: 'bbbbbbbb', variant: 'atomic', pgn: pgn() },
      { id: 'cccccccc', variant: 'standard', pgn: '1. e4 Ke4' },
    ]
    const { fetcher, calls } = fake(respond(lines.map((line) => JSON.stringify(line)).join('\n')))
    const { games, skipped } = await fetchLichessGames('BEN', { max: 5, token: 'secret', fetcher })
    expect(games.map((game) => [game.externalId, game.userSide])).toEqual([['aaaaaaaa', 'b']])
    expect(skipped).toBe(2)
    expect((calls[0]![1]!.headers as Record<string, string>).Authorization).toBe('Bearer secret')
    expect(calls[0]![0]).not.toContain('secret')
  })

  it('turns failures into messages the user can act on', async () => {
    const list = (response: Response | Error, token: string | null = null) => fetchLichessGames('anna', { max: 5, token, fetcher: fake(response).fetcher })
    await expect(list(respond('', 404))).rejects.toMatchObject({ code: 'sign-in' })
    await expect(list(respond('', 404), 't')).rejects.toMatchObject({ code: 'not-found' })
    await expect(list(respond('', 429, { 'Retry-After': '30' }))).rejects.toThrow('Wait 30 seconds')
    await expect(list(new TypeError('failed'))).rejects.toMatchObject({ code: 'network' })
    await expect(list(respond('', 500), 't')).rejects.toThrow('500')
  })
})

describe('Lichess sign-in', () => {
  beforeEach(() => {
    localStorage.clear()
    sessionStorage.clear()
  })

  it('uses the PKCE challenge from RFC 7636', async () => {
    expect(await challengeFor('dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk')).toBe('E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM')
  })

  it('asks for no permissions and completes the exchange', async () => {
    const url = new URL(await authorizeUrl())
    expect(url.origin).toBe('https://lichess.org')
    expect(url.searchParams.get('scope')).toBeNull()
    const { fetcher, calls } = fake(respond({ access_token: 'tok', expires_in: 3600 }), new Response(null, { status: 204 }))
    const params = new URLSearchParams({ code: 'abc', state: url.searchParams.get('state')! })
    expect(await completeLichessSignIn(params, fetcher)).toBe(true)
    expect(lichessToken()).toBe('tok')
    expect(lichessToken(Date.now() + 3_700_000)).toBeNull()
    const body = calls[0]![1]!.body as URLSearchParams
    expect(await challengeFor(body.get('code_verifier')!)).toBe(url.searchParams.get('code_challenge'))
    await disconnectLichess(fetcher)
    expect(lichessToken()).toBeNull()
    expect(calls[1]![1]!.method).toBe('DELETE')
  })

  it('refuses a reply that does not belong to this sign-in', async () => {
    await authorizeUrl()
    const { fetcher, calls } = fake()
    await expect(completeLichessSignIn(new URLSearchParams({ code: 'abc', state: 'forged' }), fetcher)).rejects.toMatchObject({ code: 'sign-in' })
    expect(calls).toHaveLength(0)
    expect(await completeLichessSignIn(new URLSearchParams({ code: 'abc', state: 'x' }), fetcher)).toBe(false)
  })
})

describe('Chess.com', () => {
  it('lists months newest first and only follows the API host', async () => {
    const host = 'https://api.chess.com/pub/player/anna/games'
    const { fetcher, calls } = fake(respond({ archives: [`${host}/2025/11`, `${host}/2025/12`, 'https://evil.example/2025/12'] }))
    expect((await fetchArchives('Anna', undefined, fetcher)).map((month) => month.label)).toEqual(['December 2025', 'November 2025'])
    expect(calls[0]![0]).toBe(`${host}/archives`)
    await expect(fetchArchives('nobody', undefined, fake(respond({}, 404)).fetcher)).rejects.toMatchObject({ code: 'not-found' })
  })

  it('offers the PGN file when Chess.com does not answer', async () => {
    await expect(fetchArchives('anna', undefined, fake(new TypeError('Failed to fetch')).fetcher)).rejects.toThrow('import the PGN file')
  })

  it('imports standard games and counts the rest', async () => {
    const { fetcher } = fake(
      respond({
        games: [
          { url: 'https://www.chess.com/game/live/1', uuid: 'u1', rules: 'chess', end_time: 1, pgn: pgn('anna', 'ben') },
          { url: 'https://www.chess.com/game/live/2', uuid: 'u2', rules: 'chess960', end_time: 2, pgn: pgn() },
        ],
      }),
    )
    const { games, skipped } = await fetchArchive({ url: 'https://api.chess.com/pub/player/anna/games/2025/12', label: '' }, 'Anna', undefined, fetcher)
    expect(games).toHaveLength(1)
    expect(games[0]).toMatchObject({ externalId: 'u1', userSide: 'w', source: 'chesscom' })
    expect(skipped).toBe(1)
  })
})

describe('saving', () => {
  it('stores the same game once', async () => {
    vi.stubGlobal('fetch', async () => respond('', 500))
    const store = freshStore()
    const game = { source: 'pgn' as const, tree: parsePgn(pgn()), userSide: sideOf('anna', 'Anna', 'Ben') }
    expect(await importGames(store, [game, game])).toMatchObject({ added: [{ userSide: 'w', speed: 'blitz' }], duplicates: 1 })
    expect(await importGames(store, [game])).toMatchObject({ added: [], duplicates: 1 })
    expect(await store.load('games')).toHaveLength(1)
    vi.unstubAllGlobals()
  })
})
