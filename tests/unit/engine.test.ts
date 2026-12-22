import { describe, expect, it, vi } from 'vitest'
import { START_FEN } from '@/features/chess/position'
import { EngineClient, EngineError, SearchCancelled, type EngineTransport } from '@/features/engine/client'
import { deviceProfile } from '@/features/engine/device'
import { expectedFor, expectedWhite, formatScore, fromUci } from '@/features/engine/score'
import { EngineService } from '@/features/engine/service'
import { parseUci } from '@/features/engine/uci'

class FakeTransport implements EngineTransport {
  sent: string[] = []
  terminated = false
  onmessage: EngineTransport['onmessage'] = null
  onerror: EngineTransport['onerror'] = null
  postMessage(message: string) {
    this.sent.push(message)
    if (message === 'uci') queueMicrotask(() => this.say('uciok'))
    if (message === 'isready') queueMicrotask(() => this.say('readyok'))
  }
  terminate() {
    this.terminated = true
  }
  say(line: string) {
    this.onmessage?.({ data: line })
  }
  count(prefix: string) {
    return this.sent.filter((line) => line.startsWith(prefix)).length
  }
}
const tick = () => new Promise((resolve) => setTimeout(resolve, 0))

describe('UCI parsing', () => {
  it('reads a full info line', () => {
    const message = parseUci('info depth 12 seldepth 18 multipv 2 score cp 34 nodes 1200 nps 60000 hashfull 3 time 20 pv e2e4 e7e5', 'w')
    expect(message).toEqual({
      type: 'info',
      info: { line: { rank: 2, depth: 12, score: { kind: 'cp', cp: 34 }, pv: ['e2e4', 'e7e5'] }, nodes: 1200, nps: 60000, timeMs: 20 },
    })
  })
  it('flips scores when Black is to move', () => {
    const message = parseUci('info depth 9 score cp 120 pv e7e5', 'b')
    expect(message.type === 'info' && message.info.line.score).toEqual({ kind: 'cp', cp: -120 })
  })
  it('ignores bounds, currmove lines and strings', () => {
    expect(parseUci('info depth 9 score cp 10 lowerbound pv e2e4', 'w').type).toBe('other')
    expect(parseUci('info depth 9 currmove e2e4 currmovenumber 1', 'w').type).toBe('other')
    expect(parseUci('info string NNUE evaluation', 'w').type).toBe('other')
  })
  it('reads bestmove, including positions without a move', () => {
    expect(parseUci('bestmove e2e4 ponder e7e5', 'w')).toEqual({ type: 'bestmove', move: 'e2e4' })
    expect(parseUci('bestmove (none)', 'w')).toEqual({ type: 'bestmove', move: null })
  })
})

describe('score conversion', () => {
  it.each([
    [fromUci('cp', 120, 'w'), '+1.2'],
    [fromUci('cp', 240, 'b'), '-2.4'],
    [fromUci('cp', 0, 'b'), '0.0'],
    [fromUci('cp', -3, 'w'), '0.0'],
    [fromUci('mate', 3, 'w'), 'M3'],
    [fromUci('mate', -3, 'w'), '-M3'],
    [fromUci('mate', 3, 'b'), '-M3'],
    [fromUci('mate', -2, 'b'), 'M2'],
    [fromUci('mate', 0, 'b'), '1-0'],
    [fromUci('cp', 1530, 'w'), '+15'],
  ])('%j is shown as %s', (score, text) => expect(formatScore(score)).toBe(text))

  it('maps to a symmetric expected score', () => {
    expect(expectedWhite({ kind: 'cp', cp: 0 })).toBe(0.5)
    expect(expectedFor({ kind: 'cp', cp: 150 }, 'w')).toBeCloseTo(expectedFor({ kind: 'cp', cp: -150 }, 'b'), 12)
    expect(expectedFor({ kind: 'mate', moves: 4, winner: 'b' }, 'w')).toBe(0)
  })
})

describe('engine client', () => {
  it('waits for bestmove before starting the next position', async () => {
    const transport = new FakeTransport()
    const client = new EngineClient(transport)
    const first = client.search({ fen: START_FEN, depth: 20 })
    first.catch(() => {})
    await tick()
    const second = client.search({ fen: '4k3/8/8/8/8/8/8/Q3K3 w - - 0 1', depth: 5 })
    expect(transport.sent.at(-1)).toBe('stop')
    expect(transport.count('go')).toBe(1)
    await expect(first).rejects.toBeInstanceOf(SearchCancelled)
    transport.say('info depth 20 score cp 30 pv e2e4')
    transport.say('bestmove e2e4')
    expect(transport.count('go')).toBe(2)
    transport.say('info depth 5 score cp 900 pv a1a8')
    transport.say('bestmove a1a8')
    expect(await second).toMatchObject({ bestMove: 'a1a8', depth: 5 })
  })

  it('records the depth at which the choice settled', async () => {
    const transport = new FakeTransport()
    const search = new EngineClient(transport).search({ fen: START_FEN, depth: 6 })
    await tick()
    transport.say('info depth 1 score cp 10 pv d2d4')
    transport.say('info depth 2 score cp 10 pv e2e4')
    transport.say('info depth 3 score cp 10 pv d2d4')
    transport.say('info depth 4 score cp 10 pv d2d4')
    transport.say('bestmove d2d4')
    expect((await search).settledDepth).toBe(3)
  })

  it('only sends options that changed', async () => {
    const transport = new FakeTransport()
    const client = new EngineClient(transport)
    for (let i = 0; i < 2; i += 1) {
      const search = client.search({ fen: START_FEN, depth: 2, lines: 3 })
      await tick()
      transport.say('bestmove e2e4')
      await search
    }
    expect(transport.count('setoption name MultiPV')).toBe(1)
  })

  it('reports only finished iterations, so that lines of two depths are never mixed', async () => {
    const worker = new FakeTransport()
    const client = new EngineClient(worker)
    const seen: string[] = []
    const search = client.search({ fen: START_FEN, depth: 12, lines: 2 }, (update) => seen.push(update.lines.map((line) => `${line.depth}${line.pv[0]}`).join(' ')))
    await vi.waitFor(() => expect(worker.count('go')).toBe(1))
    worker.say('info depth 11 multipv 1 score cp 30 pv e2e4')
    expect(seen).toEqual([])
    worker.say('info depth 11 multipv 2 score cp 20 pv d2d4')
    worker.say('info depth 12 multipv 1 score cp 45 pv d2d4')
    expect(seen.at(-1)).toBe('11e2e4 11d2d4')
    worker.say('info depth 12 multipv 2 score cp 25 pv e2e4')
    worker.say('bestmove d2d4')
    expect((await search).lines.map((line) => `${line.depth}${line.pv[0]}`)).toEqual(['12d2d4', '12e2e4'])
  })

  it('sends the moves of a repeated position, so that Stockfish sees the repetition', async () => {
    const worker = new FakeTransport()
    const client = new EngineClient(worker)
    void client.search({ fen: 'ignored', depth: 8, history: { fen: START_FEN, moves: ['g1f3', 'g8f6'] } }).catch(() => {})
    await vi.waitFor(() => expect(worker.count('go')).toBe(1))
    expect(worker.sent).toContain(`position fen ${START_FEN} moves g1f3 g8f6`)
    client.dispose()
  })

  it('rejects pending work when the worker crashes', async () => {
    const transport = new FakeTransport()
    const search = new EngineClient(transport).search({ fen: START_FEN, depth: 2 })
    transport.onerror?.({ message: 'boom' })
    await expect(search).rejects.toBeInstanceOf(EngineError)
    expect(transport.terminated).toBe(true)
  })
})

describe('engine service', () => {
  it('shares one worker, releases it when idle and starts again on demand', async () => {
    const made: FakeTransport[] = []
    const service = new EngineService(() => {
      const transport = new FakeTransport()
      made.push(transport)
      return transport
    }, 20)
    const run = async () => {
      const search = service.search({ fen: START_FEN, depth: 1 })
      await tick()
      made.at(-1)!.say('bestmove e2e4')
      await search
    }
    await run()
    await run()
    expect(made).toHaveLength(1)
    expect(service.phase).toBe('ready')
    await vi.waitFor(() => expect(made[0]!.terminated).toBe(true))
    expect(service.phase).toBe('off')
    await run()
    expect(made).toHaveLength(2)
    service.release()
  })
})

it('reduces engine defaults on small devices', () => {
  expect(deviceProfile({ deviceMemory: 2, hardwareConcurrency: 8 })).toMatchObject({ lowPower: true, hash: 16 })
  expect(deviceProfile({ deviceMemory: 16, hardwareConcurrency: 10 }).lowPower).toBe(false)
  const workers = (nav: Parameters<typeof deviceProfile>[0]) => deviceProfile(nav).reviewWorkers
  expect(workers({ deviceMemory: 8, hardwareConcurrency: 16 })).toBe(4)
  expect(workers({ deviceMemory: 8, hardwareConcurrency: 6 })).toBe(3)
  expect(workers({ deviceMemory: 4, hardwareConcurrency: 8 })).toBe(2)
  expect(workers({ hardwareConcurrency: 1 })).toBe(1)
  // Phones and tablets, with and without the fields that only Chrome has.
  expect(workers({ deviceMemory: 8, hardwareConcurrency: 8, userAgentData: { mobile: true } })).toBe(1)
  expect(workers({ hardwareConcurrency: 6, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X)' })).toBe(1)
  expect(workers({ hardwareConcurrency: 8, userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', maxTouchPoints: 5 })).toBe(1)
})

describe('an engine that goes silent', () => {
  it('fails the search instead of hanging, and a stopped one sooner', async () => {
    const transport = new FakeTransport()
    const client = new EngineClient(transport, { silenceMs: 120 })
    await expect(client.search({ fen: START_FEN, depth: 9 })).rejects.toThrow('Stockfish stopped responding.')
    expect(transport.terminated).toBe(true)

    const stuck = new FakeTransport()
    const next = new EngineClient(stuck, { silenceMs: 1200 })
    const controller = new AbortController()
    const cancelled = next.search({ fen: START_FEN, depth: 9 }, undefined, controller.signal)
    await tick()
    controller.abort()
    await expect(cancelled).rejects.toBeInstanceOf(SearchCancelled)
    await vi.waitFor(() => expect(next.alive).toBe(false), { timeout: 5000 })
  })

  it('is left alone while it reports, and while it has nothing to do', async () => {
    const transport = new FakeTransport()
    const client = new EngineClient(transport, { silenceMs: 600 })
    const search = client.search({ fen: START_FEN, depth: 9 })
    await tick()
    const talk = setInterval(() => transport.say('info depth 3 score cp 20 pv e2e4'), 50)
    await new Promise((resolve) => setTimeout(resolve, 900))
    clearInterval(talk)
    transport.say('bestmove e2e4')
    await expect(search).resolves.toMatchObject({ bestMove: 'e2e4' })
    await new Promise((resolve) => setTimeout(resolve, 900))
    expect(client.alive).toBe(true)
  })
})

it('reports a browser that refuses to start a worker, and can try again', async () => {
  let refuse = true
  const transport = new FakeTransport()
  const service = new EngineService(() => {
    if (refuse) throw new Error('SecurityError')
    return transport
  })
  await expect(service.search({ fen: START_FEN })).rejects.toBeInstanceOf(EngineError)
  expect(service.phase).toBe('failed')
  refuse = false
  const search = service.search({ fen: START_FEN, depth: 2 })
  await tick()
  transport.say('info depth 2 score cp 20 pv e2e4')
  transport.say('bestmove e2e4')
  await expect(search).resolves.toMatchObject({ bestMove: 'e2e4' })
  service.release()
})
