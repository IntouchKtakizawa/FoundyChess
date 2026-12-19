import { describe, expect, it } from 'vitest'
import { parsePgn, toPgn } from '@/features/chess/pgn'
import { START_FEN } from '@/features/chess/position'
import { mainline } from '@/features/chess/tree'
import { agreeDraw, checkFlag, currentFen, makeMove, newGame, remaining, resign, restore, takeBack, toTree, type PlayConfig, type PlayState } from '@/features/play/game'

const config: PlayConfig = { mode: 'local', level: 3, userSide: 'w', baseMs: 60_000, incrementMs: 1000, startFen: START_FEN }
const play = (state: PlayState, moves: string, at = 0) => moves.split(' ').reduce((current, move) => makeMove(current, move, at)!, state)

describe('playing', () => {
  it('ends by checkmate and records the result', () => {
    const state = play(newGame(config, 0), 'f3 e5 g4 Qh4')
    expect(state.outcome).toEqual({ result: '0-1', text: 'Black wins by checkmate' })
    expect(makeMove(state, 'a3')).toBeNull()
  })

  it('refuses illegal moves', () => {
    expect(makeMove(newGame(config), 'e5')).toBeNull()
  })

  it('draws by threefold repetition', () => {
    expect(play(newGame({ ...config, baseMs: 0 }), 'Nf3 Nf6 Ng1 Ng8 Nf3 Nf6 Ng1 Ng8').outcome?.result).toBe('1/2-1/2')
  })

  it('handles resignation and agreed draws', () => {
    expect(resign(newGame(config), 'w').outcome?.result).toBe('0-1')
    expect(agreeDraw(newGame(config)).outcome?.result).toBe('1/2-1/2')
  })
})

describe('clocks', () => {
  it('start with the first move and add the increment', () => {
    let state = makeMove(newGame(config, 0), 'e4', 5000)!
    expect(state.clocks).toEqual({ w: 60_000, b: 60_000 })
    state = makeMove(state, 'e5', 15_000)!
    expect(state.clocks.b).toBe(51_000)
    expect(remaining(state, 'w', 20_000)).toBe(55_000)
  })

  it('lose on time, also when the move arrives too late', () => {
    const state = makeMove(newGame(config, 0), 'e4', 0)!
    expect(checkFlag(state, 59_000).outcome).toBeNull()
    expect(checkFlag(state, 60_000).outcome).toEqual({ result: '1-0', text: 'White wins on time' })
    expect(makeMove(state, 'e5', 61_000)?.outcome?.result).toBe('1-0')
  })

  it('draw on time against a bare king', () => {
    const state = makeMove(newGame({ ...config, startFen: '4k3/8/8/8/8/8/4P3/4K3 b - - 0 1' }, 0), 'Ke7', 0)!
    expect(checkFlag(state, 70_000).outcome?.result).toBe('1/2-1/2')
  })
})

describe('take back and restore', () => {
  it('returns the move to the user against the computer', () => {
    const state = play(newGame({ ...config, mode: 'computer' }), 'e4 e5 Nf3 Nc6')
    expect(takeBack(state).moves).toHaveLength(2)
    expect(currentFen(takeBack(play(newGame(config), 'e4')))).toBe(START_FEN)
  })

  it('restores a saved game without charging for the time away', () => {
    const state = makeMove(newGame(config, 0), 'e4', 1000)!
    const back = restore(JSON.stringify(state), 9_999_999)!
    expect(remaining(back, 'b', 9_999_999)).toBe(60_000)
  })

  it('rejects damaged or altered saves', () => {
    const state = play(newGame(config, 0), 'e4 e5')
    expect(restore('{broken')).toBeNull()
    expect(restore('{}')).toBeNull()
    expect(restore(JSON.stringify({ ...state, moves: [{ ...state.moves[0], fen: 'changed' }] }))).toBeNull()
  })

  it('exports a game that can be read back', () => {
    const tree = parsePgn(toPgn(toTree(play(newGame({ ...config, mode: 'computer' }, 0), 'e4 e5 Nf3'), 'Stockfish, Club')))
    expect(mainline(tree).slice(1).map((node) => node.san)).toEqual(['e4', 'e5', 'Nf3'])
    expect(tree.headers).toMatchObject({ White: 'You', Black: 'Stockfish, Club', TimeControl: '60+1' })
  })
})
