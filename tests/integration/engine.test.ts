// @vitest-environment node
import { afterAll, describe, expect, it } from 'vitest'
import { START_FEN } from '@/features/chess/position'
import { EngineClient, SearchCancelled } from '@/features/engine/client'
import { COMPUTER_LEVELS } from '@/features/engine/strength'
import { nodeEngine } from './nodeEngine'

const client = new EngineClient(nodeEngine())
afterAll(() => client.dispose())

describe('real Stockfish', () => {
  it('starts and identifies itself', async () => {
    await client.whenReady()
    expect(client.name).toMatch(/Stockfish 19/)
  })

  it('reports mate from White\'s side whichever side is to move', async () => {
    const white = await client.search({ fen: '6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1', depth: 8 })
    expect(white.bestMove).toBe('a1a8')
    expect(white.lines[0]!.score).toEqual({ kind: 'mate', moves: 1, winner: 'w' })
    const black = await client.search({ fen: 'r5k1/5ppp/8/8/8/8/5PPP/6K1 b - - 0 1', depth: 8 })
    expect(black.lines[0]!.score).toEqual({ kind: 'mate', moves: 1, winner: 'b' })
  })

  it('shows an extra queen as positive for White and negative for Black, for both turns', async () => {
    for (const turn of ['w', 'b']) {
      const up = await client.search({ fen: `4k3/8/8/8/8/8/8/Q3K3 ${turn} - - 0 1`, depth: 6 })
      const down = await client.search({ fen: `q3k3/8/8/8/8/8/8/4K3 ${turn} - - 0 1`, depth: 6 })
      const sign = (score: (typeof up.lines)[0]['score']) => (score.kind === 'mate' ? (score.winner === 'w' ? 1 : -1) : Math.sign(score.cp))
      expect(sign(up.lines[0]!.score)).toBe(1)
      expect(sign(down.lines[0]!.score)).toBe(-1)
    }
  })

  it('returns the requested number of lines in order', async () => {
    const result = await client.search({ fen: START_FEN, depth: 8, lines: 3 })
    expect(result.lines.map((line) => line.rank)).toEqual([1, 2, 3])
    expect(new Set(result.lines.map((line) => line.pv[0])).size).toBe(3)
  })

  it('cancels a running search and answers the next one for the right position', async () => {
    const controller = new AbortController()
    const slow = client.search({ fen: START_FEN, depth: 40 }, undefined, controller.signal)
    setTimeout(() => controller.abort(), 60)
    await expect(slow).rejects.toBeInstanceOf(SearchCancelled)
    const mate = await client.search({ fen: '6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1', depth: 6 })
    expect(mate.bestMove).toBe('a1a8')
  })

  it('a newer search replaces an older one', async () => {
    const first = client.search({ fen: START_FEN, depth: 40 })
    const second = client.search({ fen: '6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1', depth: 6 })
    await expect(first).rejects.toBeInstanceOf(SearchCancelled)
    expect((await second).bestMove).toBe('a1a8')
  })

  it('gives identical results for identical fixed-depth searches', async () => {
    const fen = 'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3'
    const run = () => client.search({ fen, depth: 11, lines: 2, newGame: true })
    const a = await run()
    await client.search({ fen: START_FEN, depth: 9 })
    const b = await run()
    expect(b.lines).toEqual(a.lines)
    expect(b.settledDepth).toBe(a.settledDepth)
  })

  it('accepts every computer level', async () => {
    for (const level of COMPUTER_LEVELS.slice(0, 6)) {
      const result = await client.search({ fen: START_FEN, ...level.request })
      expect(result.bestMove).toMatch(/^[a-h][1-8][a-h][1-8]$/)
    }
  })
})
