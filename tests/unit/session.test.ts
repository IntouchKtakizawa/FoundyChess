import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ANALYSIS_CONFIG } from '@/features/analysis/config'
import { AnalysisSession, type AnalysisOptions, type AnalysisState, type AnalysisTarget } from '@/features/analysis/session'
import { playMove, positionKey, START_FEN } from '@/features/chess/position'
import { EngineError, SearchCancelled, type SearchRequest, type SearchResult, type SearchUpdate } from '@/features/engine/client'
import { identify, type PathStep } from '@/features/engine/identity'
import type { Score } from '@/types'

const OPTIONS: AnalysisOptions = { enabled: true, depth: 18, seconds: 0, lines: 3, hash: 16 }
const cp = (value: number): Score => ({ kind: 'cp', cp: value })

function walk(moves: string[], start = START_FEN): PathStep[] {
  const path: PathStep[] = [{ fen: start, uci: '', san: '' }]
  for (const move of moves) {
    const made = playMove(path.at(-1)!.fen, move)!
    path.push({ fen: made.fen, uci: made.uci, san: made.san })
  }
  return path
}

interface Call {
  request: SearchRequest
  aborted: boolean
  update(depth: number, score: Score, pv?: string[]): void
  finish(score: Score, pv?: string[], second?: Score): void
  fail(error: Error): void
}

/** An engine that answers only when told to, and that can answer after it was cancelled. */
function manualEngine() {
  const calls: Call[] = []
  const search = vi.fn((request: SearchRequest, onUpdate?: (update: SearchUpdate) => void, signal?: AbortSignal) =>
    new Promise<SearchResult>((resolve, reject) => {
      const pack = (depth: number, score: Score, pv: string[], second?: Score) => ({
        lines: [{ rank: 1, depth, score, pv }, ...(second ? [{ rank: 2, depth, score: second, pv: ['a2a3'] }] : [])],
        depth, nodes: 1, nps: 1000,
      })
      const call: Call = {
        request,
        aborted: false,
        update: (depth, score, pv = ['e2e4']) => onUpdate?.(pack(depth, score, pv)),
        finish: (score, pv = ['e2e4'], second) => resolve({ ...pack(request.depth!, score, pv, second), bestMove: pv[0]!, settledDepth: 1 }),
        fail: reject,
      }
      signal?.addEventListener('abort', () => {
        call.aborted = true
        reject(new SearchCancelled())
      })
      calls.push(call)
    }))
  return { calls, search, last: () => calls.at(-1)! }
}

describe('analysis session', () => {
  let engine: ReturnType<typeof manualEngine>
  let session: AnalysisSession
  let seen: AnalysisState[]
  const show = (path: PathStep[], options: Partial<AnalysisOptions> = {}, target: Partial<AnalysisTarget> = {}) =>
    session.update({ path, game: 1, ...target }, { ...OPTIONS, ...options })
  const settle = () => vi.advanceTimersByTimeAsync(400)
  const state = () => session.getState()

  beforeEach(() => {
    vi.useFakeTimers()
    engine = manualEngine()
    session = new AnalysisSession(engine.search, { now: () => Date.now() })
    seen = []
    session.subscribe(() => seen.push(session.getState()))
  })
  afterEach(() => {
    session.stop()
    vi.useRealTimers()
  })

  /** Finishes every search with a score that depends on the position only. */
  const finishAll = async (score: (fen: string) => Score, pv: (fen: string) => string[] = () => ['a2a3']) => {
    for (let i = 0; i < 12 && state().status !== 'complete' && state().status !== 'ended'; i += 1) {
      await settle()
      const call = engine.last()
      if (!call.aborted) call.finish(score(call.request.fen), pv(call.request.fen))
      await settle()
    }
  }

  it('keeps the old evaluation on the bar until the new one is reliable', async () => {
    show(walk([]))
    await finishAll(() => cp(40))
    expect(state().bar).toEqual({ score: cp(40), pending: false })
    show(walk(['e4']))
    expect(state().bar).toEqual({ score: cp(40), pending: true })
    expect(state().evaluation).toBeNull()
    await settle()
    for (const [depth, score] of [[1, 300], [4, -250], [9, 180]] as const) engine.last().update(depth, cp(score), ['e7e5'])
    await settle()
    expect(state().bar).toEqual({ score: cp(40), pending: true })
    engine.last().update(10, cp(35), ['e7e5'])
    await settle()
    expect(state().bar).toEqual({ score: cp(35), pending: false })
  })

  it('moves the bar only now and then while a search deepens', async () => {
    show(walk([]))
    await settle()
    const call = engine.last()
    for (let depth = 10; depth < 14; depth += 1) {
      call.update(depth, cp(depth))
      await vi.advanceTimersByTimeAsync(130)
    }
    expect(new Set(seen.map((item) => JSON.stringify(item.bar.score))).size).toBe(2) // none, then depth 10
    call.finish(cp(99))
    await settle()
    expect(state().evaluation).toEqual(cp(99))
  })

  it('ignores answers that arrive for an older position', async () => {
    show(walk(['e4']))
    await settle()
    const old = engine.last()
    show(walk(['e4', 'e5']))
    await settle()
    expect(old.aborted).toBe(true)
    old.update(30, cp(900))
    old.finish(cp(900))
    await settle()
    expect(state().evaluation).toBeNull()
    expect(state().lines).toEqual([])
    engine.last().finish(cp(20), ['g1f3'])
    await settle()
    expect(state().evaluation).toEqual(cp(20))
  })

  it('searches only the last position after quick steps', async () => {
    const moves = ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6']
    for (let i = 0; i <= moves.length; i += 1) {
      show(walk(moves.slice(0, i)))
      await vi.advanceTimersByTimeAsync(20)
    }
    await settle()
    // The very first position may start at once. None of the positions on the way does.
    expect(engine.calls.filter((call) => !call.aborted)).toHaveLength(1)
    expect(engine.calls.length).toBeLessThanOrEqual(2)
    expect(engine.last().request.fen).toBe(walk(moves).at(-1)!.fen)
  })

  it('shows a known position at once, without a new search', async () => {
    show(walk(['e4']))
    await finishAll((fen) => cp(fen.includes('4P3') ? 25 : 30))
    const before = engine.calls.length
    show(walk([]))
    expect(state().evaluation).toEqual(cp(30))
    show(walk(['e4']))
    expect(state()).toMatchObject({ status: 'complete', evaluation: cp(25), bar: { pending: false } })
    expect(state().move?.classification).toBeDefined()
    await settle()
    expect(engine.calls).toHaveLength(before)
  })

  it('does not restart when nothing changed', async () => {
    show(walk(['e4']))
    await settle()
    for (let i = 0; i < 5; i += 1) show(walk(['e4']))
    await settle()
    expect(engine.calls).toHaveLength(1)
    expect(engine.last().aborted).toBe(false)
  })

  it('judges a move from both positions and never shows a class before both are searched', async () => {
    show(walk(['f3', 'e5', 'g4']))
    await settle()
    expect(state().move).toBeNull()
    expect(state().commentary).toMatchObject({ pending: true })
    engine.last().finish({ kind: 'mate', moves: 1, winner: 'b' }, ['d8h4'])
    await settle()
    expect(state().move).toBeNull()
    expect(state().evaluation).toEqual({ kind: 'mate', moves: 1, winner: 'b' })
    engine.last().finish(cp(-80), ['d2d4'])
    await settle()
    expect(state().move).toMatchObject({ san: 'g4', classification: 'blunder', cpLoss: null, side: 'w', bestSan: 'd4' })
    expect(state().commentary).toMatchObject({ pending: false, headline: '2. g4 is a blunder' })
  })

  it('changes the class at most once, when the deeper searches are done', async () => {
    show(walk(['e4', 'e5', 'Nf3']))
    await finishAll((fen) => cp(engine.last().request.depth === 18 && fen === walk(['e4', 'e5', 'Nf3']).at(-1)!.fen ? 10 : 40))
    const classes = seen.map((item) => item.move?.classification).filter((item, index, all) => item && item !== all[index - 1])
    expect(classes.length).toBeLessThanOrEqual(2)
    expect(state().status).toBe('complete')
  })

  it('sees the game from White\'s side when Black moves', async () => {
    show(walk(['e4', 'f6']))
    await finishAll((fen) => cp(fen === walk(['e4']).at(-1)!.fen ? 30 : 130), (fen) => (fen.includes(' b ') ? ['e7e5'] : ['d2d4']))
    expect(state().move).toMatchObject({ side: 'b', cpLoss: 100 })
    expect(state().previousEvaluation).toEqual(cp(30))
    expect(state().evaluation).toEqual(cp(130))
  })

  it('looks one move further back only when a missed chance is possible', async () => {
    const path = walk(['e4', 'f5', 'a3'])
    const scores = new Map([[path[0]!.fen, 30], [path[1]!.fen, 30], [path[2]!.fen, 300], [path[3]!.fen, 60]])
    show(path)
    await finishAll((fen) => cp(scores.get(fen)!), (fen) => (fen === path[2]!.fen ? ['e4f5'] : ['e7e5']))
    expect(engine.calls.some((call) => call.request.fen === path[1]!.fen)).toBe(true)
    expect(state().move).toMatchObject({ classification: 'missed', missedOpportunity: true })
  })

  it('reports a finished game without asking the engine for it', async () => {
    show(walk(['f3', 'e5', 'g4', 'Qh4']))
    expect(state().bar).toEqual({ score: { kind: 'mate', moves: 0, winner: 'b' }, pending: false })
    await settle()
    expect(engine.calls.every((call) => call.request.fen !== state().fen)).toBe(true)
    engine.last().finish({ kind: 'mate', moves: 1, winner: 'b' }, ['d8h4'])
    await finishAll(() => ({ kind: 'mate', moves: 1, winner: 'b' }), () => ['d8h4'])
    expect(state()).toMatchObject({ status: 'ended', move: { classification: 'best' } })
  })

  it('reports an engine failure, clears the bar and recovers on retry', async () => {
    show(walk([]))
    await finishAll(() => cp(40))
    show(walk(['e4']))
    await settle()
    engine.last().fail(new EngineError('boom'))
    await settle()
    expect(state()).toMatchObject({ status: 'error', error: 'boom', bar: { score: null, pending: false }, move: null })
    session.retry()
    await finishAll(() => cp(20))
    expect(state()).toMatchObject({ status: 'complete', error: null, evaluation: cp(20) })
  })

  it('does not judge a move by a search that the time limit stopped too early', async () => {
    const shallow = new AnalysisSession(async (request) => ({ lines: [{ rank: 1, depth: 5, score: cp(request.fen.length), pv: ['a2a3'] }], depth: 5, nodes: 1, nps: 1, bestMove: 'a2a3', settledDepth: 1 }))
    shallow.update({ path: walk(['e4']), game: 1 }, { ...OPTIONS, seconds: 3 })
    await settle()
    expect(shallow.getState()).toMatchObject({ status: 'complete', move: null, commentary: { pending: true } })
  })

  it('does not carry an evaluation over to another game', async () => {
    show(walk([]))
    await finishAll(() => cp(700))
    show(walk(['d4']), {}, { game: 2 })
    expect(state().bar).toEqual({ score: null, pending: true })
  })

  it('prefers a saved review and searches only the current position', async () => {
    show(walk(['f3', 'e5', 'g4']))
    await finishAll((fen) => cp(fen.includes('6P1') ? -900 : -50), () => ['d7d5'])
    const review = { ...state().move!, classification: 'mistake' as const }
    const second = manualEngine()
    const other = new AnalysisSession(second.search)
    other.update({ path: walk(['f3', 'e5', 'g4']), game: 1, review }, { ...OPTIONS, depth: 14 })
    expect(other.getState().move?.classification).toBe('mistake')
    await settle()
    second.last().finish(cp(-900), ['d7d5'])
    await settle()
    expect(second.calls).toHaveLength(1)
    expect(other.getState().status).toBe('complete')
  })

  it('keeps the judging search independent of earlier ones and never goes back to a shallower depth', async () => {
    show(walk([]))
    await settle()
    expect(engine.last().request).toMatchObject({ depth: ANALYSIS_CONFIG.live.judgeDepth, newGame: true })
    engine.last().finish(cp(30))
    await settle()
    expect(engine.last().request).toMatchObject({ depth: 18, newGame: false })
    engine.last().update(3, cp(-500))
    await settle()
    expect(state()).toMatchObject({ depth: 14, evaluation: cp(30), status: 'refining' })
  })

  it('stays quiet while switched off and shows what it already knows', async () => {
    show(walk([]), { enabled: false })
    await settle()
    expect(engine.calls).toHaveLength(0)
    expect(state()).toMatchObject({ status: 'off', bar: { score: null, pending: false } })
    show(walk([]), { enabled: false }, { known: cp(12) })
    expect(state().bar.score).toEqual(cp(12))
  })
})

describe('position identity', () => {
  it('ignores move order and the move number, but not the halfmove clock', () => {
    expect(identify(walk(['Nf3', 'Nf6', 'Nc3'])).id).toBe(identify(walk(['Nc3', 'Nf6', 'Nf3'])).id)
    const late = START_FEN.replace('0 1', '0 30')
    expect(identify([{ fen: late, uci: '', san: '' }]).id).toBe(identify(walk([])).id)
    const tired = START_FEN.replace('0 1', '80 60')
    expect(identify([{ fen: tired, uci: '', san: '' }]).id).not.toBe(identify(walk([])).id)
  })

  it('keeps repeated positions apart and gives the engine their history', () => {
    const dance = ['Nf3', 'Nf6', 'Ng1', 'Ng8']
    const once = identify(walk(dance))
    const fresh = identify([{ fen: once.fen, uci: '', san: '' }])
    expect(positionKey(once.fen)).toBe(positionKey(START_FEN))
    expect(once.id).not.toBe(fresh.id)
    expect(once.history).toEqual({ fen: START_FEN, moves: ['g1f3', 'g8f6', 'f3g1', 'f6g8'] })
    expect(identify(walk([...dance, 'e4'])).history).toBeUndefined()
  })
})
