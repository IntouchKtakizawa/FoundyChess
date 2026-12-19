import { describe, expect, it } from 'vitest'
import { checkFen, checkedKing, legalTargets, lineToSan, materialBalance, numberedLine, playMove, positionStatus, START_FEN } from '@/features/chess/position'

const play = (fen: string, ...moves: string[]) => {
  const fens = [fen]
  for (const move of moves) {
    const made = playMove(fens.at(-1)!, move)
    if (!made) throw new Error(`illegal ${move}`)
    fens.push(made.fen)
  }
  return fens
}

describe('legal moves', () => {
  it('accepts legal moves and rejects illegal ones', () => {
    expect(playMove(START_FEN, 'e2e4')?.san).toBe('e4')
    expect(playMove(START_FEN, 'Nf3')?.uci).toBe('g1f3')
    expect(playMove(START_FEN, 'e2e5')).toBeNull()
    expect(playMove(START_FEN, 'Ke2')).toBeNull()
  })

  it('does not let a pinned piece expose its king', () => {
    expect(playMove('4r1k1/8/8/8/8/8/4N3/4K3 w - - 0 1', 'e2c3')).toBeNull()
  })

  it('castles both ways and moves the rook', () => {
    const fen = 'r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1'
    expect(playMove(fen, 'e1g1')).toMatchObject({ san: 'O-O', fen: 'r3k2r/8/8/8/8/8/8/R4RK1 b kq - 1 1' })
    expect(playMove(fen, 'O-O-O')?.fen).toBe('r3k2r/8/8/8/8/8/8/2KR3R b kq - 1 1')
  })

  it('refuses to castle through check or without the right', () => {
    expect(playMove('4kr2/8/8/8/8/8/8/4K2R w K - 0 1', 'O-O')).toBeNull()
    expect(playMove('4k3/8/8/8/8/8/8/4K2R w - - 0 1', 'O-O')).toBeNull()
  })

  it('captures en passant only on the very next move', () => {
    const fens = play(START_FEN, 'e4', 'a6', 'e5', 'd5')
    expect(playMove(fens.at(-1)!, 'e5d6')).toMatchObject({ san: 'exd6', fen: expect.stringMatching(/^rnbqkbnr\/1pp1pppp\/p2P4\/8\//) })
    const later = play(fens.at(-1)!, 'h3', 'h6')
    expect(playMove(later.at(-1)!, 'e5d6')).toBeNull()
  })

  it('requires a promotion piece and supports underpromotion', () => {
    const fen = '8/P6k/8/8/8/8/8/K7 w - - 0 1'
    expect(playMove(fen, 'a7a8')).toBeNull()
    expect(playMove(fen, 'a7a8n')?.san).toBe('a8=N')
    expect(legalTargets(fen, 'a7')).toEqual([{ to: 'a8', capture: false, promotion: true }])
  })
})

describe('endings', () => {
  it('detects checkmate and names the winner', () => {
    const fens = play(START_FEN, 'f3', 'e5', 'g4', 'Qh4')
    expect(positionStatus(fens)).toEqual({ over: true, check: true, reason: 'checkmate', winner: 'b' })
    expect(checkedKing(fens.at(-1)!)).toBe('e1')
  })

  it('detects stalemate', () => {
    expect(positionStatus(['7k/5Q2/6K1/8/8/8/8/8 b - - 0 1'])).toMatchObject({ reason: 'stalemate', winner: null })
  })

  it('detects threefold repetition from the path, not from one position', () => {
    const fens = play(START_FEN, 'Nf3', 'Nf6', 'Ng1', 'Ng8', 'Nf3', 'Nf6', 'Ng1')
    expect(positionStatus(fens).over).toBe(false)
    const third = playMove(fens.at(-1)!, 'Ng8')!
    expect(positionStatus([...fens, third.fen])).toMatchObject({ over: true, reason: 'threefold' })
    expect(positionStatus([third.fen]).over).toBe(false)
  })

  it('detects the fifty-move rule at one hundred half-moves', () => {
    expect(positionStatus(['4k3/8/8/8/8/8/4R3/4K3 b - - 99 80']).over).toBe(false)
    expect(positionStatus(['4k3/8/8/8/8/8/4R3/4K3 b - - 100 80'])).toMatchObject({ reason: 'fifty-move' })
  })

  it('detects insufficient material', () => {
    expect(positionStatus(['4k3/8/8/8/8/8/4B3/4K3 w - - 0 1'])).toMatchObject({ reason: 'insufficient' })
    expect(positionStatus(['4k3/8/8/8/8/8/4P3/4K3 w - - 0 1']).over).toBe(false)
  })
})

describe('FEN', () => {
  it('normalises short forms', () => {
    expect(checkFen('4k3/8/8/8/8/8/4P3/4K3')).toEqual({ ok: true, fen: '4k3/8/8/8/8/8/4P3/4K3 w - - 0 1' })
    expect(checkFen(`  ${START_FEN}  `)).toEqual({ ok: true, fen: START_FEN })
  })

  it.each([
    ['', /Enter a FEN/],
    ['hello', /FEN/],
    ['8/8/8/8/8/8/8/K7 w - - 0 1', /king/i],
    ['4k3/4R3/8/8/8/8/8/4K3 w - - 0 1', /Black is in check but it is White's turn/],
  ])('rejects %j with a useful message', (fen, message) => {
    const result = checkFen(fen)
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error).toMatch(message)
  })
})

describe('notation helpers', () => {
  it('converts engine lines and stops at an illegal move', () => {
    expect(lineToSan(START_FEN, ['e2e4', 'e7e5', 'e4e5', 'd7d5'])).toEqual(['e4', 'e5'])
  })

  it('numbers lines from either side', () => {
    expect(numberedLine(START_FEN, ['e4', 'e5', 'Nf3'])).toBe('1. e4 e5 2. Nf3')
    expect(numberedLine('4k3/8/8/8/8/8/4P3/4K3 b - - 0 7', ['Kd7', 'e4'])).toBe('7... Kd7 8. e4')
  })

  it('counts material from White\'s side', () => {
    expect(materialBalance(START_FEN)).toBe(0)
    expect(materialBalance('4k3/8/8/8/8/8/4R3/4K2q w - - 0 1')).toBe(-4)
  })
})
