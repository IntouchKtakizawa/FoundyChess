import { beforeEach, describe, expect, it, vi } from 'vitest'
import { cacheKey, clearImportCache, remembered } from '@/features/imports/cache'
import { clearCooldowns, cooldownLeft } from '@/features/imports/cooldown'
import { ImportError, request } from '@/features/imports/http'
import { newestOf, syncChessCom, syncLichess } from '@/features/imports/sync'
import { freshStore, respond, storedGame } from '../helpers'

const settle = () => new Promise((resolve) => setTimeout(resolve, 5))

beforeEach(() => {
  clearCooldowns()
  clearImportCache()
  vi.unstubAllGlobals()
})

describe('requests to one site', () => {
  /** A fetch whose replies are given out by hand. */
  const manual = () => {
    const open: { url: string; reply: (response: Response) => void }[] = []
    const fetcher = ((url: string, init?: RequestInit) =>
      new Promise<Response>((resolve, reject) => {
        open.push({ url, reply: resolve })
        init?.signal?.addEventListener('abort', () => reject(init.signal!.reason as Error))
      })) as typeof fetch
    return { open, fetcher }
  }

  it('are sent one at a time, and sites do not wait for each other', async () => {
    const { open, fetcher } = manual()
    const first = request('Lichess', 'a', {}, fetcher)
    const second = request('Lichess', 'b', {}, fetcher)
    const other = request('Chess.com', 'c', {}, fetcher)
    await settle()
    expect(open.map((item) => item.url)).toEqual(['a', 'c'])
    let push!: ReadableStreamDefaultController<Uint8Array>
    open[0]!.reply(new Response(new ReadableStream({ start: (controller) => void (push = controller) })))
    await settle()
    // The first reply is still arriving.
    expect(open).toHaveLength(2)
    push.enqueue(new TextEncoder().encode('done'))
    push.close()
    expect(await (await first).text()).toBe('done')
    await settle()
    expect(open.map((item) => item.url)).toEqual(['a', 'c', 'b'])
    open[1]!.reply(respond('x'))
    open[2]!.reply(respond('y', 404))
    expect((await other).ok).toBe(true)
    expect((await second).status).toBe(404)
  })

  it('leave the queue when cancelled, before and after being sent', async () => {
    const { open, fetcher } = manual()
    const [running, waiting] = [new AbortController(), new AbortController()]
    const first = request('Lichess', 'a', { signal: running.signal }, fetcher)
    const second = request('Lichess', 'b', { signal: waiting.signal }, fetcher)
    const third = request('Lichess', 'c', {}, fetcher)
    await settle()
    waiting.abort()
    await expect(second).rejects.toThrow()
    expect(open.map((item) => item.url)).toEqual(['a'])
    running.abort()
    await expect(first).rejects.toThrow()
    await settle()
    expect(open.map((item) => item.url)).toEqual(['a', 'c'])
    open[1]!.reply(respond('ok'))
    await third
  })

  it('stop for at least a minute after a rate limit, also for those already waiting and after a reload', async () => {
    const calls: string[] = []
    const fetcher = (async (url: string) => {
      calls.push(url)
      return respond('', 429)
    }) as unknown as typeof fetch
    const both = await Promise.allSettled([request('Lichess', 'a', {}, fetcher), request('Lichess', 'b', {}, fetcher)])
    expect(both.map((item) => (item as PromiseRejectedResult).reason)).toEqual([expect.objectContaining({ code: 'rate-limited' }), expect.objectContaining({ code: 'rate-limited' })])
    expect(calls).toEqual(['a'])
    expect(cooldownLeft('lichess')).toBeGreaterThan(55)
    // A reload loses the module's memory, not the session's.
    vi.resetModules()
    const fresh = await import('@/features/imports/cooldown')
    expect(fresh.cooldownLeft('lichess')).toBeGreaterThan(55)
    expect(fresh.cooldownLeft('chesscom')).toBe(0)
  })

  it('say so when the device is offline, without trying', async () => {
    const fetcher = vi.fn()
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValueOnce(false)
    await expect(request('Lichess', 'a', {}, fetcher as unknown as typeof fetch)).rejects.toMatchObject({ code: 'offline' })
    expect(fetcher).not.toHaveBeenCalled()
  })
})

describe('remembered answers', () => {
  it('are used until they are too old, and failures are not kept', async () => {
    let now = 0
    const load = vi.fn(async () => now)
    const read = () => remembered('k', 100, load, () => now)
    expect(await read()).toBe(0)
    now = 99
    expect(await read()).toBe(0)
    now = 100
    expect(await read()).toBe(100)
    await expect(remembered('bad', 100, async () => Promise.reject(new ImportError('network', 'x')))).rejects.toThrow()
    expect(await remembered('bad', 100, async () => 'fine')).toBe('fine')
  })

  it('are limited in number, the one used longest ago going first', async () => {
    const load = vi.fn(async () => 1)
    await remembered('first', Infinity, load)
    for (let index = 0; index < 23; index += 1) await remembered(`n${index}`, Infinity, load)
    await remembered('first', Infinity, load)
    expect(load).toHaveBeenCalledTimes(24)
    await remembered('one more', Infinity, load)
    await remembered('first', Infinity, load)
    expect(load).toHaveBeenCalledTimes(25)
    await remembered('n0', Infinity, load)
    expect(load).toHaveBeenCalledTimes(26)
  })

  it('tell a signed-in answer from an anonymous one', () => {
    expect(cacheKey('lichess', 'anna', true)).not.toBe(cacheKey('lichess', 'anna', false))
  })
})

const stamp = (time: number) => {
  const iso = new Date(time).toISOString()
  return `[UTCDate "${iso.slice(0, 10).replace(/-/g, '.')}"]\n[UTCTime "${iso.slice(11, 19)}"]`
}
const START = Date.UTC(2026, 2, 1, 10)
const HOUR = 3_600_000
const gamePgn = (index: number, white = 'Anna') => `[White "${white}"]\n[Black "Rival${index}"]\n[Result "1-0"]\n${stamp(START + index * HOUR)}\n\n1. e4 e5 1-0`

describe('getting new games', () => {
  /** Answers like the export: `count` games an hour apart, by since, sort and max. */
  const lichess = (count: number, fail?: (request: number) => Response | null) => {
    const asked: URLSearchParams[] = []
    vi.stubGlobal('fetch', async (input: string) => {
      if (!input.startsWith('https://lichess.org')) return respond('', 500)
      const params = new URL(input).searchParams
      asked.push(params)
      const failure = fail?.(asked.length)
      if (failure) return failure
      const since = Number(params.get('since') ?? 0)
      const all = Array.from({ length: count }, (_, index) => ({ id: `game${String(index).padStart(4, '0')}`, createdAt: START + index * HOUR, variant: 'standard', speed: 'blitz', pgn: gamePgn(index) })).filter((game) => game.createdAt >= since)
      if (params.get('sort') !== 'dateAsc') all.reverse()
      return respond(all.slice(0, Number(params.get('max'))).map((game) => JSON.stringify(game)).join('\n'))
    })
    return asked
  }
  const stored = (index: number, change = {}) => storedGame({ id: `lichess-game${String(index).padStart(4, '0')}`, playedAt: START + index * HOUR, pgn: gamePgn(index), ...change })

  it('goes on from the newest stored game over several pages', async () => {
    const asked = lichess(212)
    const store = freshStore('sync')
    await store.put('games', stored(1))
    const progress: number[] = []
    expect(await syncLichess(store, 'anna', { onProgress: (added) => progress.push(added) })).toEqual({ added: 210, complete: true })
    expect(asked.map((params) => params.get('sort'))).toEqual(['dateAsc', 'dateAsc', 'dateAsc', 'dateDesc'])
    expect(asked[0]!.get('since')).toBe(String(START + HOUR))
    expect(progress.at(-1)).toBe(210)
    expect(await store.load('games')).toHaveLength(211)
    // Nothing new: one request, one for correspondence, and nothing is stored twice.
    expect(await syncLichess(store, 'anna')).toEqual({ added: 0, complete: true })
    expect(asked).toHaveLength(6)
  })

  it('finds a correspondence game that began before the newest stored one and ended after it', async () => {
    const row = (id: string, start: number, end: number) => JSON.stringify({ id, createdAt: START + start * HOUR, lastMoveAt: START + end * HOUR, variant: 'standard', speed: 'correspondence', pgn: gamePgn(start) })
    vi.stubGlobal('fetch', async (input: string) => {
      if (!input.startsWith('https://lichess.org')) return respond('', 500)
      return respond(new URL(input).searchParams.get('perfType') === 'correspondence' ? `${row('longgame', 1, 90)}\n${row('pastgame', 2, 20)}` : '')
    })
    const store = freshStore('sync')
    await store.put('games', stored(50))
    expect((await syncLichess(store, 'anna')).added).toBe(1)
    // The one that ended earlier was left out before, perhaps on purpose.
    expect((await store.load('games')).map((game) => game.id).sort()).toEqual(['lichess-game0050', 'lichess-longgame'])
  })

  it('leaves no gap when it is cut off', async () => {
    const store = freshStore('sync')
    await store.put('games', stored(0))
    lichess(250, (request) => (request === 2 ? respond('', 500) : null))
    await expect(syncLichess(store, 'anna')).rejects.toThrow('500')
    const kept = (await store.load('games')).map((game) => game.id).sort()
    expect(kept).toHaveLength(100)
    expect(kept.at(-1)).toBe('lichess-game0099')
    lichess(250)
    expect((await syncLichess(store, 'anna')).added).toBe(150)
  })

  it('takes one page of the newest games when there is none yet', async () => {
    const asked = lichess(150)
    const store = freshStore('sync')
    expect(await syncLichess(store, 'anna')).toEqual({ added: 100, complete: true })
    expect(asked).toHaveLength(1)
    expect(asked[0]!.get('sort')).toBe('dateDesc')
  })

  it('looks only at games this player was found in', () => {
    const games = [stored(1), stored(5, { userSide: null }), stored(6, { white: 'Someone' }), stored(7, { source: 'chesscom' }), stored(8, { playedAt: 0 })]
    expect(newestOf(games, 'lichess', 'ANNA')).toBe(START + HOUR)
    expect(newestOf([], 'lichess', 'anna')).toBeNull()
  })

  it('reads every Chess.com month since the newest game, not only the last', async () => {
    const host = 'https://api.chess.com/pub/player/anna/games'
    const asked: string[] = []
    vi.stubGlobal('fetch', async (input: string) => {
      if (!input.startsWith(host)) return respond('', 500)
      asked.push(input.slice(host.length))
      if (input.endsWith('/archives')) return respond({ archives: ['2026/01', '2026/02', '2026/03', '2026/04'].map((month) => `${host}/${month}`) })
      return respond({ games: [{ url: `x/${input.slice(-2)}`, uuid: input.slice(-2), rules: 'chess', end_time: 1, pgn: gamePgn(1) }] })
    })
    const store = freshStore('sync')
    await store.put('games', stored(1, { id: 'chesscom-x', source: 'chesscom', playedAt: Date.UTC(2026, 1, 20) }))
    expect((await syncChessCom(store, 'anna')).added).toBe(3)
    expect(asked).toEqual(['/archives', '/2026/02', '/2026/03', '/2026/04'])
    // Closed months are not asked for again.
    await syncChessCom(store, 'anna')
    expect(asked.filter((path) => path !== '/archives')).toHaveLength(3)
  })
})
