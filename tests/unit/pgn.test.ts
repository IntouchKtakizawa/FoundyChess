import { describe, expect, it } from 'vitest'
import { parsePgn, parsePgnBatch, splitPgn, toPgn } from '@/features/chess/pgn'
import { addMove, createTree, getNode, isMainline, mainline, promote, removeFrom, ROOT } from '@/features/chess/tree'

const ANNOTATED = `[Event "Test"]
[White "A \\"Ace\\" Player"]
[Black "B"]
[Result "1-0"]

1. e4 {[%clk 0:03:00] King's pawn} e5 {[%clk 0:02:58.5]} 2. Nf3 $1 (2. f4 exf4 (2... d5 3. exd5) 3. Nf3) 2... Nc6
3. Bb5 a6?! ; a line comment
4. O-O 1-0`

const sans = (pgn: string) => mainline(parsePgn(pgn)).slice(1).map((node) => node.san)

describe('PGN import', () => {
  it('reads tags, clocks, comments, glyphs and the main line', () => {
    const tree = parsePgn(ANNOTATED)
    const line = mainline(tree)
    expect(tree.headers.White).toBe('A "Ace" Player')
    expect(line.slice(1).map((node) => node.san)).toEqual(['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'O-O'])
    expect(line[1]).toMatchObject({ clock: 180, comment: "King's pawn" })
    expect(line[2]!.clock).toBe(178.5)
    expect(line[3]!.nags).toEqual([1])
    expect(line[6]).toMatchObject({ nags: [6], comment: 'a line comment' })
  })

  it('keeps nested variations attached to the right move', () => {
    const tree = parsePgn(ANNOTATED)
    const e5 = mainline(tree)[2]!
    const [, f4] = e5.children
    expect(getNode(tree, f4!).san).toBe('f4')
    const replies = getNode(tree, f4!).children.map((id) => getNode(tree, id).san)
    expect(replies).toEqual(['exf4', 'd5'])
  })

  it('round-trips through export without losing anything', () => {
    const first = parsePgn(ANNOTATED)
    const second = parsePgn(toPgn(first))
    expect(second.nodes).toEqual(first.nodes)
    expect(second.headers).toMatchObject(first.headers)
  })

  it('accepts compact and zero-castling notation', () => {
    expect(sans('1.e4 e5 2.Nf3 Nc6 3.Bc4 Bc5 4.0-0')).toEqual(['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'O-O'])
  })

  it('starts from a FEN tag and writes it back', () => {
    const fen = '4k3/8/8/8/8/8/4P3/4K3 b - - 0 7'
    const tree = parsePgn(`[FEN "${fen}"]\n\n7... Kd7 8. e4 *`)
    expect(getNode(tree, ROOT).fen).toBe(fen)
    expect(toPgn(tree)).toContain('[SetUp "1"]')
    expect(toPgn(tree)).toContain('7... Kd7 8. e4')
  })

  it.each([
    ['1. e4 e5 2. Ke3', /Move 2\. Ke3 is not legal/],
    ['1. e4 {oops', /never closed/],
    ['1. e4 (1. d4', /never closed/],
    ['1. e4 )', /never opened/],
    ['just some words', /not legal/],
    ['', /No chess moves/],
    ['[Variant "Atomic"]\n\n1. e4', /Atomic/],
  ])('explains what is wrong with %j', (pgn, message) => {
    expect(() => parsePgn(pgn)).toThrow(message)
  })
})

describe('multi-game files', () => {
  it('splits on tag sections, even with bracket text inside comments', () => {
    const file = '[White "A"]\n\n1. e4 {\n[White "not a tag"]\n} e5 1-0\n\n\n[White "B"]\n\n1. d4 *\n'
    expect(splitPgn(file)).toHaveLength(2)
  })

  it('imports the good games and reports the broken one', () => {
    const batch = parsePgnBatch('[White "A"]\n\n1. e4 *\n\n[White "B"]\n\n1. e5 *\n\n[White "C"]\n\n1. c4 *')
    expect(batch.games.map((game) => game.headers.White)).toEqual(['A', 'C'])
    expect(batch.errors).toEqual([{ index: 2, message: expect.stringMatching(/e5 is not legal/) }])
  })
})

describe('move tree', () => {
  it('reuses an existing move, and branches for a new one', () => {
    const a = addMove(createTree(), ROOT, 'e4')!
    const again = addMove(a.tree, ROOT, 'e2e4')!
    expect(again.id).toBe(a.id)
    const b = addMove(a.tree, ROOT, 'd4')!
    expect(getNode(b.tree, ROOT).children).toEqual([a.id, b.id])
    expect(isMainline(b.tree, b.id)).toBe(false)
    expect(isMainline(promote(b.tree, b.id), b.id)).toBe(true)
  })

  it('removes a move with its continuation', () => {
    const tree = parsePgn('1. e4 e5 2. Nf3 Nc6')
    const cut = removeFrom(tree, mainline(tree)[2]!.id)
    expect(Object.keys(cut.nodes)).toHaveLength(2)
    expect(mainline(cut).map((node) => node.san)).toEqual(['', 'e4'])
  })

  it('does not change the original tree', () => {
    const tree = createTree()
    addMove(tree, ROOT, 'e4')
    expect(getNode(tree, ROOT).children).toEqual([])
  })
})
