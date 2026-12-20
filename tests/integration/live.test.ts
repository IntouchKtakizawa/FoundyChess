// @vitest-environment node
import { afterAll, describe, expect, it } from 'vitest'
import { AnalysisSession, type AnalysisState } from '@/features/analysis/session'
import { unsupportedMoves } from '@/features/coach/grounding'
import { mateInOne } from '@/features/analysis/boardFacts'
import { passTurn } from '@/features/analysis/judge'
import { parsePgn } from '@/features/chess/pgn'
import { playMove } from '@/features/chess/position'
import { mainline } from '@/features/chess/tree'
import { EngineClient } from '@/features/engine/client'
import type { PathStep } from '@/features/engine/identity'
import type { MoveClass } from '@/types'
import { nodeEngine } from './nodeEngine'

const client = new EngineClient(nodeEngine())
const open = () => new AnalysisSession((request, onUpdate, signal) => client.search(request, onUpdate, signal))
const OPTIONS = { enabled: true, depth: 14, seconds: 0, lines: 3, hash: 32 }
afterAll(() => client.dispose())

function finished(session: AnalysisSession, positionFen: string): Promise<AnalysisState> {
  return new Promise((resolve) => {
    const check = () => {
      const state = session.getState()
      if (state.fen === positionFen && ['complete', 'ended', 'error'].includes(state.status)) resolve(state)
    }
    session.subscribe(check)
    check()
  })
}

async function judge(fen: string, san: string): Promise<AnalysisState> {
  const move = playMove(fen, san)!
  const session = open()
  const path: PathStep[] = [{ fen, uci: '', san: '' }, move]
  session.update({ path, game: 1 }, OPTIONS)
  const state = await finished(session, move.fen)
  session.stop()
  return state
}

/** Moves named in the text that neither the engine nor the rules of chess supplied. */
function invented(state: AnalysisState): string[] {
  const move = state.move!
  const passed = passTurn(move.fenAfter)
  const text = state.commentary!.points.map((point) => point.text).join(' ')
  const line = [...move.replyLine, move.secondSan ?? '', mateInOne(move.fenAfter) ?? '', (passed && mateInOne(passed)) ?? ''].filter(Boolean)
  return unsupportedMoves(text, { fen: move.fenAfter, side: 'w', score: null, mainLine: line, move: { ...move, label: '', expectedBefore: 0, expectedAfter: 0 } })
}

const MORPHY = '4kb1r/p2n1ppp/4q3/4p1B1/4P3/1Q6/PPP2PPP/2KR4 w k - 1 16'

describe('real Stockfish judges', () => {
  it.each<[string, string, string, MoveClass]>([
    ['Morphy\'s queen sacrifice', MORPHY, 'Qb8+', 'brilliant'],
    ['Lasker\'s queen sacrifice', 'rn3rk1/pbppq1pp/1p2pb2/4N2Q/3PN3/3B4/PPP2PPP/R3K2R w KQ - 7 11', 'Qxh7+', 'brilliant'],
    ['Fischer\'s queen sacrifice as Black', 'r3r1k1/pp3pbp/1qp3p1/2B5/2BP2b1/Q1n2N2/P4PPP/3R1K1R b - - 5 17', 'Be6', 'brilliant'],
    ['the same sacrifice in a game that is won anyway', '4kb1r/p2n1ppp/8/4p1B1/4P3/1Q6/PPP2PPP/2KR4 w k - 1 16', 'Qb8+', 'best'],
    ['taking a queen that was left hanging', 'rnb1kbnr/ppp1pppp/8/3q4/8/2N5/PPPP1PPP/R1BQKBNR w KQkq - 0 3', 'Nxd5', 'best'],
    ['checkmate', '6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1', 'Ra8#', 'best'],
    ['checkmate by Black', 'r5k1/5ppp/8/8/8/8/5PPP/6K1 b - - 0 1', 'Ra1#', 'best'],
    ['passing over checkmate', '6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1', 'h3', 'missed'],
    ['walking into checkmate', 'rnbqkbnr/pppp1ppp/8/4p3/8/5P2/PPPPP1PP/RNBQKBNR w KQkq - 0 2', 'g4', 'blunder'],
    ['walking into checkmate as Black', 'r1bqkbnr/pppp1ppp/2n5/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 3 3', 'Nf6', 'blunder'],
    ['the only legal move', '7k/8/8/8/8/8/6q1/K7 w - - 0 1', 'Kb1', 'best'],
  ])('%s', async (_, fen, san, expected) => {
    const state = await judge(fen, san)
    expect(state.error).toBeNull()
    expect(state.move?.classification).toBe(expected)
    expect(state.commentary?.pending).toBe(false)
    expect(invented(state)).toEqual([])
    expect(state.commentary!.points.map((point) => point.text).join(' ')).not.toMatch(/undefined|null|NaN|in -/)
  })

  it('an unsound queen sacrifice as a blunder, and says what was better', async () => {
    const state = await judge('r1bqkbnr/pppp1ppp/2n5/4p2Q/4P3/8/PPPP1PPP/RNB1KBNR w KQkq - 2 3', 'Qxf7+')
    expect(state.move).toMatchObject({ classification: 'blunder', isSacrifice: false })
    const texts = new Map(state.commentary!.points.map((point) => [point.kind, point.text]))
    expect(texts.get('material')).toContain('loses 8 points')
    expect(texts.get('alternative')).toContain(state.move!.bestSan!)
  })

  it('a coming third repetition as a draw, which the position alone cannot show', async () => {
    // White is a queen down, but Ng1 would bring this position about for the third time.
    const start = 'rnbqkb1r/pppppppp/5n2/8/8/8/PPPPPPPP/RNB1KBNR b KQkq - 0 1'
    const path: PathStep[] = [{ fen: start, uci: '', san: '' }]
    for (const san of ['Ng8', 'Nf3', 'Nf6', 'Ng1', 'Ng8', 'Nf3', 'Nf6']) path.push(playMove(path.at(-1)!.fen, san)!)
    const last = path.at(-1)!.fen
    const score = async (steps: PathStep[]) => {
      const session = open()
      session.update({ path: steps, game: 1 }, OPTIONS)
      const { evaluation } = await finished(session, last)
      session.stop()
      return evaluation
    }
    expect(await score(path)).toEqual({ kind: 'cp', cp: 0 })
    const alone = await score(path.slice(-1))
    expect(alone?.kind === 'cp' ? alone.cp : 0).toBeLessThan(-500)
  })
})

it('ends on the right position after racing through a whole game', async () => {
  const path: PathStep[] = mainline(parsePgn('1. e4 e5 2. Nf3 d6 3. d4 Bg4 4. dxe5 Bxf3 5. Qxf3 dxe5 6. Bc4 Nf6 7. Qb3 Qe7 8. Nc3 c6 9. Bg5 b5 *'))
  const session = open()
  const labels: string[] = []
  session.subscribe(() => {
    const { move, fen } = session.getState()
    if (move) labels.push(`${fen === move.fenAfter}`)
  })
  const go = (length: number) => session.update({ path: path.slice(0, length), game: 1 }, OPTIONS)
  for (const pause of [0, 15, 45, 160]) {
    for (const length of [2, 9, 4, 12, 7, path.length]) {
      go(length)
      await new Promise((resolve) => setTimeout(resolve, pause))
    }
  }
  const state = await finished(session, path.at(-1)!.fen)
  expect(state.move).toMatchObject({ san: 'b5', side: 'b' })
  expect(['inaccuracy', 'mistake', 'blunder']).toContain(state.move!.classification)
  expect(labels.every((label) => label === 'true')).toBe(true)
  session.stop()
})
