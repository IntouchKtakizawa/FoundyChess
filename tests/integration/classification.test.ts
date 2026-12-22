// @vitest-environment node
import { afterAll, describe, expect, it } from 'vitest'
import { finalEval, judgeMove, type PositionEval } from '@/features/analysis/judge'
import { playMove, positionStatus } from '@/features/chess/position'
import { EngineClient } from '@/features/engine/client'
import { identify, type PathStep } from '@/features/engine/identity'
import type { MoveClass, MoveJudgement } from '@/types'
import { nodeEngine } from './nodeEngine'

const client = new EngineClient(nodeEngine(), { startMs: 600_000 })
afterAll(() => client.dispose())
const DEPTH = 12

async function evaluate(path: readonly PathStep[]): Promise<PositionEval> {
  const status = positionStatus(path.map((step) => step.fen))
  if (status.over) return finalEval(status)
  const result = await client.search({ ...identify(path), depth: DEPTH, lines: 2, hash: 16, newGame: true })
  return { score: result.lines[0]!.score, lines: result.lines, depth: result.depth, settledDepth: result.settledDepth }
}

/** Plays `line` from `fen` and judges its last move the way a review does. */
async function judge(fen: string, line: string): Promise<MoveJudgement> {
  const path: PathStep[] = [{ fen, uci: '', san: '' }]
  for (const move of line.split(' ')) path.push(playMove(path.at(-1)!.fen, move)!)
  const last = path.length - 1
  return judgeMove({
    fenBefore: path[last - 1]!.fen,
    move: path[last]!,
    previous: last > 1 ? path[last - 1] : undefined,
    before: await evaluate(path.slice(0, -1)),
    after: await evaluate(path),
    beforeOpponent: last > 1 ? (await evaluate(path.slice(0, -2))).score : undefined,
    isTheory: false,
  }).judgement
}

type Case = [why: string, fen: string, line: string, expected: MoveClass, isSacrifice: boolean]

describe('moves that version 2 judged wrongly', () => {
  it.each<Case>([
    ['an underpromotion with check that can be taken', '1k4r1/p5r1/3R3p/3Np2n/2Q1P2b/P4P1K/1PP3p1/5N2 w - - 0 34', 'Nb4 g1=N+', 'great', false],
    ['taking a rook and promoting to a knight, the only winning move', '8/5rbk/p2Q4/1p2N1pp/8/7P/PP3pb1/4RK2 w - - 0 45', 'Kxg2 fxe1=N+', 'great', false],
    ['making a queen', '3r3k/R5p1/1p2P2p/8/8/7P/PP1p2PK/8 w - - 0 35', 'e7 d1=Q', 'best', false],
    ['a queen for two rooks', '6k1/rr2ppbp/2Qp1np1/PP1P4/4P3/6PP/5PBK/8 b - - 2 31', 'Rc7 b6', 'great', false],
    ['20...Ng4 of Rotlewi - Rubinstein: the knight for the bishop on d3', '2rr2k1/1b2qppp/pb2pn2/1p2P3/1P3P2/P1NB4/1B2Q1PP/R4RK1 w - - 1 20', 'Kh1 Ng4', 'great', false],
  ])('%s', async (_why, fen, line, expected, isSacrifice) => {
    const move = await judge(fen, line)
    expect(move).toMatchObject({ classification: expected, isSacrifice })
  }, 300_000)

  it.each([
    ['the queen that is given back for the pawn it was', 'R5nq/p1p5/2p5/k6p/8/1QPB3b/PP3PpK/R1B5 b - - 0 25', 'g1=Q+'],
    ['21...Qh4 of Rotlewi - Rubinstein, with other moves as good', '2rr2k1/1b2qppp/pb2p3/1p2P3/1P3Pn1/P1NB4/1B2Q1PP/R4R1K w - - 3 21', 'Be4 Qh4'],
    ['an offer with a won game either way', 'r2r2k1/pp3ppp/n1p1qb2/5p1B/3P3n/1Q4B1/PP2NPPP/2KR3R w - - 16 18', 'Qxe6 Bg5+ f4'],
  ])('is not brilliant: %s', async (_why, fen, line) => {
    expect((await judge(fen, line)).classification).not.toBe('brilliant')
  }, 300_000)

  it('is not great when the next search refutes it', async () => {
    expect((await judge('r4k1r/1p2qBp1/2p2n2/p1p1p3/P3PPp1/3P4/1PP5/R3QRK1 w - - 1 25', 'Bg6 Qd6 Qc3')).classification).not.toBe('great')
  }, 300_000)
})

describe('sacrifices that stay brilliant', () => {
  it.each<Case>([
    ['a rook to get a pawn through', '8/4PR2/6p1/8/3p2KP/8/3kr3/8 b - - 0 44', 'd3 Rf2', 'brilliant', true],
    ['a rook to stop a pawn', 'r7/P2R3p/4p3/8/8/3p1P2/2k3PP/5K2 w - - 5 47', 'Ke1 Rxa7', 'brilliant', true],
    ['22...Rxc3 of Rotlewi - Rubinstein', '2rr2k1/1b3ppp/pb2p3/1p2P3/1P2BPnq/P1N5/1B2Q1PP/R4R1K w - - 5 22', 'g3 Rxc3', 'brilliant', true],
    ['23...Rd2 of Rotlewi - Rubinstein', '3r2k1/1b3ppp/pb2p3/1p2P3/1P2BPnq/P1r3P1/1B2Q2P/R4R1K w - - 0 23', 'gxh4 Rd2', 'brilliant', true],
  ])('%s', async (_why, fen, line, expected, isSacrifice) => {
    const move = await judge(fen, line)
    expect(move).toMatchObject({ classification: expected, isSacrifice })
  }, 300_000)
})

describe('moves that need no praise', () => {
  it('the only legal move', async () => {
    expect(await judge('k7/8/8/8/8/8/6q1/7K w - - 0 1', 'Kxg2')).toMatchObject({ classification: 'best', forced: true })
  }, 300_000)

  it('a plain recapture', async () => {
    const move = await judge('rnbqkbnr/ppp1pppp/8/3p4/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2', 'exd5 Qxd5')
    expect(['best', 'excellent', 'good']).toContain(move.classification)
    expect(move.offered).toBe(0)
  }, 300_000)

  it('a third repetition that throws away a win is a blunder', async () => {
    const move = await judge('7k/8/8/8/8/8/1Q6/K7 b - - 0 1', 'Kh7 Qb1+ Kh8 Qb2+ Kh7 Qb1+ Kh8 Qb2+')
    expect(move).toMatchObject({ classification: 'blunder', score: { kind: 'cp', cp: 0 } })
  }, 300_000)
})
