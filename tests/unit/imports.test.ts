import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fetchArchive, fetchArchives } from '@/features/imports/chesscom'
import { clearCooldowns, cooldownLeft, noteRateLimit } from '@/features/imports/cooldown'
import { ImportError } from '@/features/imports/http'
import { fetchLichessGame, fetchLichessGames, fetchLichessProfile, LICHESS_EPOCH, lichessGameId, sideOf, type LichessFilters } from '@/features/imports/lichess'
import { dayRange } from '@/features/games/view'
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

// Requests stop after a rate limit, so one test must not leave its wait to the next.
beforeEach(clearCooldowns)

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

  it("keeps the rating pool Lichess reports, which the PGN clock alone cannot give", async () => {
    const lines = [{ id: 'dddddddd', variant: 'standard', speed: 'correspondence', pgn: pgn('Anna', 'Ben') }]
    const { fetcher } = fake(respond(lines.map((line) => JSON.stringify(line)).join('\n')))
    const { games } = await fetchLichessGames('Anna', { max: 5, token: null, fetcher })
    expect(games[0]!.speed).toBe('correspondence')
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
    await expect(list(respond('', 429, { 'Retry-After': '30' }))).rejects.toThrow('Wait a minute')
    clearCooldowns()
    await expect(list(new TypeError('failed'))).rejects.toMatchObject({ code: 'network' })
    await expect(list(respond('', 500), 't')).rejects.toThrow('500')
  })
})

const row = (id: string, createdAt: number, extra: object = {}) => ({ id, createdAt, variant: 'standard', rated: true, pgn: pgn(), ...extra })
const ndjson = (...rows: object[]) => respond(rows.map((line) => JSON.stringify(line)).join('\n'))

describe('Lichess filters and pages', () => {
  const query = async (filters: LichessFilters, before?: number) => {
    const { fetcher, calls } = fake(ndjson())
    await fetchLichessGames('anna', { max: 10, token: null, filters, before, fetcher })
    return new URL(calls[0]![0]).searchParams
  }

  it('sends the filters under the names the export documents', async () => {
    const params = await query({ speed: 'bullet', rated: false, side: 'b', since: 1700000000000, until: 1710000000000 })
    expect(Object.fromEntries(params)).toMatchObject({ max: '10', perfType: 'ultraBullet,bullet', rated: 'false', color: 'black', since: '1700000000000', until: '1710000000000', sort: 'dateDesc', pgnInJson: 'true' })
  })

  it('sends none it was not given, and keeps dates in the accepted range', async () => {
    const plain = await query({})
    for (const name of ['perfType', 'rated', 'color', 'since', 'until']) expect(plain.has(name), name).toBe(false)
    expect((await query({ since: 0 })).get('since')).toBe(String(LICHESS_EPOCH))
    expect((await query({ until: 1710000000000 }, 1700000000000)).get('until')).toBe('1700000000000')
    expect((await query({ until: 1700000000000 }, 1710000000000)).get('until')).toBe('1700000000000')
  })

  it('points to older games only after a full page, counting rows that were left out', async () => {
    const list = (max: number, ...rows: object[]) => fetchLichessGames('anna', { max, token: null, fetcher: fake(ndjson(...rows)).fetcher })
    const full = await list(2, row('aaaaaaaa', 1800000000000), row('bbbbbbbb', 1700000000000))
    expect(full.next).toBe(1699999999999)
    expect(full.games[0]!.rated).toBe(true)
    expect((await list(3, row('aaaaaaaa', 1800000000000))).next).toBeNull()
    const variants = await list(1, row('cccccccc', 1600000000000, { variant: 'atomic' }))
    expect(variants).toMatchObject({ games: [], skipped: 1, next: 1599999999999 })
  })

  it('reads current ratings and leaves out speeds never played', async () => {
    const { fetcher, calls } = fake(respond({ username: 'Anna', title: 'FM', perfs: { bullet: { games: 3, rating: 2100, prov: true }, blitz: { games: 40, rating: 2000 }, rapid: { games: 0, rating: 2500 } } }))
    expect(await fetchLichessProfile('anna', { token: null, fetcher })).toEqual({
      username: 'Anna',
      title: 'FM',
      ratings: [
        { speed: 'bullet', rating: 2100, games: 3, provisional: true },
        { speed: 'blitz', rating: 2000, games: 40, provisional: false },
      ],
    })
    expect(calls[0]![0]).toBe('https://lichess.org/api/user/anna')
    await expect(fetchLichessProfile('nobody', { token: null, fetcher: fake(respond('', 404)).fetcher })).rejects.toMatchObject({ code: 'not-found' })
    expect((await fetchLichessProfile('gone', { token: null, fetcher: fake(respond({ username: 'gone', disabled: true })).fetcher })).ratings).toEqual([])
  })

  it('never puts an unusual name into the address', async () => {
    const { fetcher, calls } = fake()
    await expect(fetchLichessGames('../account', { max: 1, token: null, fetcher })).rejects.toMatchObject({ code: 'not-found' })
    await expect(fetchLichessProfile('a?b', { token: null, fetcher })).rejects.toMatchObject({ code: 'not-found' })
    expect(calls).toHaveLength(0)
  })

  it('waits a minute after a rate limit, longer when told', async () => {
    const limited = (headers?: Record<string, string>) => {
      clearCooldowns()
      return fetchLichessGames('anna', { max: 1, token: null, fetcher: fake(respond('', 429, headers)).fetcher }).catch((error: unknown) => error)
    }
    expect(await limited({ 'Retry-After': '30' })).toMatchObject({ code: 'rate-limited', retryAfter: 60 })
    expect(await limited({ 'Retry-After': '90' })).toMatchObject({ code: 'rate-limited', retryAfter: 90 })
    const silent = await limited()
    expect(silent).toMatchObject({ retryAfter: 60 })
    clearCooldowns()
    noteRateLimit('lichess', silent, 1000)
    expect([cooldownLeft('lichess', 1000), cooldownLeft('lichess', 31_000), cooldownLeft('lichess', 61_000), cooldownLeft('chesscom', 1000)]).toEqual([60, 30, 0, 0])
    noteRateLimit('chesscom', new ImportError('network', 'x'), 1000)
    expect(cooldownLeft('chesscom', 1000)).toBe(0)
    clearCooldowns()
  })

  it('reports a reply that breaks off as a network failure', async () => {
    const line = `${JSON.stringify(row('aaaaaaaa', 1800000000000))}\n`
    const broken = (text: string) => {
      let sent = false
      return new Response(new ReadableStream({
        pull(controller) {
          if (sent) return controller.error(new TypeError('network error'))
          sent = true
          controller.enqueue(new TextEncoder().encode(text))
        },
      }))
    }
    const parts: string[] = []
    const load = (text: string) => fetchLichessGames('anna', { max: 5, token: null, fetcher: fake(broken(text)).fetcher, onPart: (part) => void parts.push(...part.games.map((game) => game.externalId!), String(part.next)) })
    await expect(load('{"id":')).rejects.toMatchObject({ code: 'network', message: expect.stringContaining('incomplete') })
    expect(parts).toEqual([])
    // What arrived before is handed over, with the place to go on from.
    await expect(load(line)).rejects.toMatchObject({ code: 'network', message: expect.stringContaining('kept') })
    expect(parts).toEqual(['aaaaaaaa', '1799999999999'])
  })

  it('counts the last day of a date range in full', () => {
    expect(dayRange('', '')).toEqual({})
    const { since, until } = dayRange('2026-03-09', '2026-03-09')
    expect(since).toBe(new Date(2026, 2, 9).getTime())
    expect(until).toBe(new Date(2026, 2, 10).getTime() - 1)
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
    const again = await importGames(store, [game])
    expect(again).toMatchObject({ added: [], duplicates: 1 })
    expect(again.ids).toEqual((await store.load('games')).map((item) => item.id))
    expect(await store.load('games')).toHaveLength(1)
    vi.unstubAllGlobals()
  })
})
