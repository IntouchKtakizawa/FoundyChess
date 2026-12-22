// @vitest-environment node
import { readFileSync } from 'node:fs'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { reviewGame } from '@/features/analysis/review'
import { parsePgn } from '@/features/chess/pgn'
import { mainline } from '@/features/chess/tree'
import { EngineClient, EngineError, SearchCancelled } from '@/features/engine/client'
import { EnginePool, type Search } from '@/features/engine/pool'
import { OpeningBook } from '@/features/openings/book'
import type { StoredReview } from '@/types'
import { nodeEngine } from './nodeEngine'

export const OPERA = `[White "Paul Morphy"]
[Black "Duke Karl / Count Isouard"]
[Result "1-0"]

1. e4 e5 2. Nf3 d6 3. d4 Bg4 4. dxe5 Bxf3 5. Qxf3 dxe5 6. Bc4 Nf6 7. Qb3 Qe7 8. Nc3 c6 9. Bg5 b5 10. Nxb5 cxb5
11. Bxb5+ Nbd7 12. O-O-O Rd8 13. Rxd7 Rxd7 14. Rd1 Qe6 15. Bxd7+ Nxd7 16. Qb8+ Nxb8 17. Rd8# 1-0`

const client = new EngineClient(nodeEngine())
const book = new OpeningBook(JSON.parse(readFileSync('public/data/openings.json', 'utf8')))
afterAll(() => client.dispose())

const alone: Search = (request, onUpdate, abort) => client.search(request, onUpdate, abort)

function review(pgn: string, signal?: AbortSignal, search: Search | readonly Search[] = alone): Promise<StoredReview> {
  const [root, ...moves] = mainline(parsePgn(pgn))
  return reviewGame({
    gameId: 'test',
    startFen: root!.fen,
    moves,
    preset: 'quick',
    search,
    engineName: () => client.name,
    isTheory: (fen) => book.has(fen),
    signal,
  })
}

describe('reviewing the Opera Game', () => {
  let first: StoredReview
  beforeAll(async () => {
    first = await review(OPERA)
  }, 120_000)

  it('reviews every move and sees the checkmate', () => {
    expect(first.moves).toHaveLength(33)
    expect(first.moves.at(-1)!.score).toEqual({ kind: 'mate', moves: 0, winner: 'w' })
    expect(first.moves.at(-1)!.loss).toBe(0)
  })

  it('rates Morphy above his opponents', () => {
    expect(first.whiteAccuracy!).toBeGreaterThan(first.blackAccuracy!)
    for (const value of [first.whiteAccuracy!, first.blackAccuracy!]) {
      expect(value).toBeGreaterThanOrEqual(0)
      expect(value).toBeLessThanOrEqual(100)
    }
  })

  it('recognises the queen sacrifice as sound', () => {
    const queenSacrifice = first.moves[30]!
    expect(queenSacrifice.san).toBe('Qb8+')
    expect(queenSacrifice.isSacrifice).toBe(true)
    expect(queenSacrifice.loss).toBe(0)
  })

  it('marks 6...Nf6, which allows the double attack 7. Qb3, as an error and keeps the opening moves as theory', () => {
    expect(['inaccuracy', 'mistake', 'blunder']).toContain(first.moves[11]!.classification)
    expect(first.moves[0]!.isTheory).toBe(true)
    expect(first.moves[20]!.isTheory).toBe(false)
  })

  it('is reproducible', async () => {
    const again = await review(OPERA)
    expect({ ...again, updatedAt: 0 }).toEqual({ ...first, updatedAt: 0 })
  }, 120_000)

  it('names the opening by position', () => {
    const fens = mainline(parsePgn(OPERA)).map((node) => node.fen)
    expect(book.classify(fens)?.name).toMatch(/^Philidor Defense/)
  })
})

it('flags the losing move of a fool\'s mate and handles the mated position', async () => {
  const result = await review('1. f3 e5 2. g4 Qh4#')
  expect(result.moves[2]!.classification).toBe('blunder')
  expect(result.moves[3]!.classification).not.toBe('blunder')
  expect(result.moves[3]!.score).toEqual({ kind: 'mate', moves: 0, winner: 'b' })
})

it('can be cancelled between and during positions', async () => {
  const controller = new AbortController()
  const running = review(OPERA, controller.signal)
  setTimeout(() => controller.abort(), 30)
  await expect(running).rejects.toBeInstanceOf(SearchCancelled)
})

describe('a pool of engines', () => {
  const GAME = OPERA.replace(/ 9\. Bg5[\s\S]*/, ' *')

  it('gives exactly the review that one engine gives, even when an engine dies on the way', async () => {
    const one = new EnginePool(() => nodeEngine(), 1)
    const single = await review(GAME, undefined, one.engines)
    one.dispose()

    const three = new EnginePool(() => nodeEngine(), 3)
    const shared = await review(GAME, undefined, three.engines)
    three.dispose()
    expect({ ...shared, updatedAt: 0 }).toEqual({ ...single, updatedAt: 0 })

    let started = 0
    const failing = new EnginePool(() => nodeEngine((child) => {
      started += 1
      if (started === 1) setTimeout(() => child.kill('SIGKILL'), 400)
    }), 2)
    const survived = await review(GAME, undefined, failing.engines)
    failing.dispose()
    expect(started).toBe(3)
    expect({ ...survived, updatedAt: 0 }).toEqual({ ...single, updatedAt: 0 })
  }, 300_000)

  it('fails with a readable error when the engines cannot run', async () => {
    const broken = new EnginePool(() => nodeEngine((child) => void child.kill('SIGKILL')), 2)
    await expect(review(GAME, undefined, broken.engines)).rejects.toBeInstanceOf(EngineError)
    broken.dispose()
  }, 60_000)
})
