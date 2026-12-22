import { afterEach, describe, expect, it, vi } from 'vitest'
import type { PositionEval } from '@/features/analysis/judge'
import { reviewGame } from '@/features/analysis/review'
import { ReviewRunner, type ReviewTask } from '@/features/analysis/runner'
import { parsePgn } from '@/features/chess/pgn'
import { START_FEN } from '@/features/chess/position'
import { mainline } from '@/features/chess/tree'
import { EngineError, SearchCancelled, type EngineTransport, type SearchRequest, type SearchResult } from '@/features/engine/client'
import type { Search } from '@/features/engine/pool'

const moves = mainline(parsePgn('1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Ba4 Nf6 *')).slice(1)
const task: ReviewTask = { gameId: 'g', startFen: START_FEN, moves, preset: 'quick' }

const answer = (request: SearchRequest): SearchResult => {
  // Any number will do, as long as it depends on the position alone.
  const cp = [...request.fen].reduce((sum, char) => (sum * 31 + char.charCodeAt(0)) % 200, 7)
  return { lines: [{ rank: 1, depth: 10, score: { kind: 'cp', cp }, pv: ['a2a3'] }], depth: 10, nodes: 1, nps: 1, bestMove: 'a2a3', settledDepth: 1 }
}
const working = (delay = 0): Search => async (request, _onUpdate, signal) => {
  await new Promise((resolve) => setTimeout(resolve, delay))
  if (signal?.aborted) throw new SearchCancelled()
  return answer(request)
}
const hanging: Search = (_request, _onUpdate, signal) => new Promise((_, reject) => signal?.addEventListener('abort', () => reject(new SearchCancelled())))
const run = (search: Search | Search[], more: Partial<Parameters<typeof reviewGame>[0]> = {}) => reviewGame({ ...task, search, engineName: () => 'fake', ...more })

describe('sharing one review between engines', () => {
  it('gives the same review for any number of engines, however fast each one is', async () => {
    const one = await run(working())
    const progress: number[] = []
    const three = await run([working(9), working(1), working(4)], { onProgress: (done) => progress.push(done) })
    expect({ ...three, updatedAt: 0 }).toEqual({ ...one, updatedAt: 0 })
    expect(progress).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9])

  })

  it('clears the hash table at the start of every stretch', async () => {
    const search = vi.fn(working())
    await run(search)
    expect(search.mock.calls.map(([request]) => request.newGame)).toEqual([true, ...Array(7).fill(false), true])
  })

  it('starts a stretch again on a new engine, because the hash table was lost', async () => {
    const fens: string[] = []
    const cleared: (boolean | undefined)[] = []
    const progress: number[] = []
    const shaky: Search = async (request) => {
      fens.push(request.fen)
      cleared.push(request.newGame)
      if (fens.length === 4) throw new EngineError('Stockfish stopped responding.')
      return answer(request)
    }
    await run(shaky, { onProgress: (done) => progress.push(done) })
    expect(fens[4]).toBe(fens[0])
    expect(cleared.slice(3, 6)).toEqual([false, true, false])
    expect(progress).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9])
  })

  it('repeats one failed search and then gives up with the real error', async () => {
    let failures = 1
    const shaky: Search = async (request) => {
      if (failures-- > 0) throw new EngineError('Stockfish stopped responding.')
      return answer(request)
    }
    await expect(run(shaky)).resolves.toMatchObject({ moves: { length: 8 } })
    failures = 2
    // The other engine never answers, so this would hang if nobody stopped it.
    await expect(run([hanging, shaky])).rejects.toThrow('Stockfish stopped responding.')
  })

  it('stops every engine when it is cancelled', async () => {
    const controller = new AbortController()
    const search = vi.fn(hanging)
    const review = run([search, search, search], { signal: controller.signal })
    // The game has two stretches, so the third engine has nothing to do.
    expect(search).toHaveBeenCalledTimes(2)
    controller.abort()
    await expect(review).rejects.toBeInstanceOf(SearchCancelled)
    expect(search).toHaveBeenCalledTimes(2)
  })

  it('goes on from the evaluations of an interrupted run', async () => {
    const found: PositionEval[] = []
    const controller = new AbortController()
    await expect(run(working(), { found, signal: controller.signal, onProgress: (done) => done === 8 && controller.abort() })).rejects.toBeInstanceOf(SearchCancelled)
    const search = vi.fn(working())
    const review = await run(search, { found })
    expect(search).toHaveBeenCalledTimes(1)
    expect({ ...review, updatedAt: 0 }).toEqual({ ...(await run(working())), updatedAt: 0 })
  })
})

/** An engine that answers each `go` after `delay`, or never when it is null. */
function transports(delay: () => number | null) {
  const all: { terminated: boolean }[] = []
  const create = () => {
    const state = { terminated: false }
    all.push(state)
    const transport: EngineTransport = {
      onmessage: null,
      onerror: null,
      terminate: () => void (state.terminated = true),
      postMessage(message) {
        const say = (data: string) => transport.onmessage?.({ data })
        if (message === 'uci') queueMicrotask(() => say('uciok'))
        if (message === 'isready') queueMicrotask(() => say('readyok'))
        if (message === 'stop') queueMicrotask(() => say('bestmove a2a3'))
        const wait = message.startsWith('go') ? delay() : null
        if (wait !== null) setTimeout(() => say('info depth 10 score cp 12 pv a2a3\nbestmove a2a3'), wait)
      },
    }
    return transport
  }
  return { all, create }
}

describe('the review runner', () => {
  afterEach(() => vi.useRealTimers())

  it('lets a review started by hand go first and then finishes the one of the queue', async () => {
    let delay: number | null = null
    const engines = transports(() => delay)
    const runner = new ReviewRunner(engines.create, 2)
    const order: string[] = []
    const waits: boolean[] = []
    const queued = runner.run({ ...task, gameId: 'queued' }, { by: 'queue', onWait: (waiting) => waits.push(waiting) }).then((review) => order.push(review.gameId))
    await vi.waitFor(() => expect(engines.all).toHaveLength(2))
    delay = 1
    const byHand = runner.run({ ...task, gameId: 'by hand' }, { by: 'user' }).then((review) => order.push(review.gameId))
    await Promise.all([queued, byHand])
    expect(order).toEqual(['by hand', 'queued'])
    expect(waits).toEqual([false, true, false])
  })

  it('shuts the engines down after the last review and at once when it is cancelled', async () => {
    let delay: number | null = 0
    const engines = transports(() => delay)
    const runner = new ReviewRunner(engines.create, 3)
    await runner.run(task, { by: 'user' })
    await vi.waitFor(() => expect(engines.all.every((engine) => engine.terminated)).toBe(true), { timeout: 8000 })

    delay = null
    const before = engines.all.length
    const controller = new AbortController()
    const review = runner.run(task, { by: 'user', signal: controller.signal })
    await vi.waitFor(() => expect(engines.all).toHaveLength(before + 2))
    controller.abort()
    await expect(review).rejects.toBeInstanceOf(SearchCancelled)
    expect(engines.all.every((engine) => engine.terminated)).toBe(true)
  })

  it('does not start a waiting review that was cancelled', async () => {
    const engines = transports(() => null)
    const runner = new ReviewRunner(engines.create, 1)
    const first = new AbortController()
    const second = new AbortController()
    const running = runner.run(task, { by: 'user', signal: first.signal })
    const waiting = runner.run(task, { by: 'queue', signal: second.signal })
    second.abort()
    await expect(waiting).rejects.toBeInstanceOf(SearchCancelled)
    first.abort()
    await expect(running).rejects.toBeInstanceOf(SearchCancelled)
  })
})
