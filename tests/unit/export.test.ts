import { describe, expect, it, vi } from 'vitest'
import { decodePgn, parsePgn, readPgnFile, sourceEval, splitPgn, toPgn } from '@/features/chess/pgn'
import { getNode, mainline, type GameTree } from '@/features/chess/tree'
import { annotatedPgn, downloadText, evalCommand, exportPgn } from '@/features/games/export'
import type { ReviewedMove } from '@/types'
import { reviewedMove, storedGame, storedReview } from '../helpers'

const PGN = `[White "Anna"]
[Black "Ben"]
[Result "0-1"]

1. f3 $1 { [%eval 5.5] [%clk 0:03:00] my idea } 1... e5 { [%clk 0:03:00] } 2. g4 (2. e4 { [%eval 0.1] } Nc6 $5) 2... Qh4# 0-1`
const cp = (value: number) => ({ kind: 'cp' as const, cp: value })
const moves: ReviewedMove[] = [
  reviewedMove({ ply: 1, side: 'w', san: 'f3', uci: 'f2f3', score: cp(-64), classification: 'inaccuracy', bestUci: 'e2e4', bestSan: 'e4', bestLine: ['e4', 'e5', 'Nf3'] }),
  reviewedMove({ ply: 2, side: 'b', san: 'e5', uci: 'e7e5', score: cp(-70), classification: 'best', bestUci: 'e7e5', bestSan: 'e5', bestLine: ['e5'] }),
  reviewedMove({ ply: 3, side: 'w', san: 'g4', uci: 'g2g4', score: { kind: 'mate', moves: 1, winner: 'b' }, classification: 'blunder', bestUci: 'e2e4', bestSan: 'e4', bestLine: ['e4', 'Nc6', 'Nc3'] }),
  reviewedMove({ ply: 4, side: 'b', san: 'Qh4#', uci: 'd8h4', score: { kind: 'mate', moves: 0, winner: 'b' }, classification: 'best', bestUci: 'd8h4', bestSan: 'Qh4#', bestLine: ['Qh4#'] }),
]
const review = storedReview({ engine: 'Stockfish 19', depth: 13, moves })
const game = storedGame({ pgn: PGN })
const childrenOf = (tree: GameTree, id: number) => getNode(tree, id).children.map((child) => getNode(tree, child).san)

describe('annotated export', () => {
  it('writes evaluation, glyph, words and the better line, and parses back', () => {
    const text = annotatedPgn(game, review)
    const tree = parsePgn(text)
    const line = mainline(tree)
    expect(line.slice(1).map((node) => node.san)).toEqual(['f3', 'e5', 'g4', 'Qh4#'])
    expect(tree.headers.Annotator).toBe('Stockfish 19, depth 13 (FoundyChess review)')
    expect(line.slice(1).map(sourceEval)).toEqual([cp(-64), cp(-70), { kind: 'mate', moves: 1, winner: 'b' }, null])
    expect(line.slice(1).map((node) => node.nags ?? [])).toEqual([[6], [], [4], []])
    expect(line[1]).toMatchObject({ clock: 180, comment: 'Inaccuracy. e4 was best. my idea' })
    expect(childrenOf(tree, 0)).toEqual(['f3', 'e4'])
    // The better move already stood there as a variation: its line is extended, not repeated.
    expect(childrenOf(tree, line[2]!.id)).toEqual(['g4', 'e4'])
    expect(text).toContain('2. e4 Nc6 $5 3. Nc3')
  })

  it("does not pass a file's own evaluations off as the engine's", () => {
    const text = annotatedPgn(game, review)
    expect(text).not.toContain('5.5')
    expect(text).not.toContain('[%eval 0.1]')
    expect(annotatedPgn(game, undefined)).toBe(toPgn(parsePgn(PGN)))
    expect(annotatedPgn(game, undefined)).not.toContain('Annotator')
  })

  it('stops where the stored game no longer matches the review', () => {
    const changed = storedGame({ pgn: '1. f3 d5 2. g4 e5' })
    const line = mainline(parsePgn(annotatedPgn(changed, review)))
    expect(line.slice(1).map((node) => Boolean(sourceEval(node)))).toEqual([true, false, false, false])
    expect(annotatedPgn(storedGame({ pgn: '1. d4 d5' }), review)).not.toContain('Annotator')
    expect(annotatedPgn(storedGame({ pgn: PGN }), storedReview({ moves: moves.slice(1) }))).not.toContain('Annotator')
  })

  it('keeps the name of an earlier annotator, once', () => {
    const tagged = storedGame({ pgn: `[Annotator "Kim"]\n${PGN}` })
    const once = annotatedPgn(tagged, review)
    expect(parsePgn(once).headers.Annotator).toBe('Kim; Stockfish 19, depth 13 (FoundyChess review)')
    const twice = annotatedPgn(storedGame({ pgn: annotatedPgn(game, review) }), review)
    expect(parsePgn(twice).headers.Annotator).toBe('Stockfish 19, depth 13 (FoundyChess review)')
  })

  it('formats evaluations the standard way', () => {
    expect([evalCommand(cp(31)), evalCommand(cp(-150)), evalCommand(cp(0)), evalCommand({ kind: 'mate', moves: 3, winner: 'w' }), evalCommand({ kind: 'mate', moves: 3, winner: 'b' })]).toEqual(['[%eval 0.31]', '[%eval -1.50]', '[%eval 0.00]', '[%eval #3]', '[%eval #-3]'])
  })

  it('exports many games that split again, annotated only where there is a review', async () => {
    const other = storedGame({ id: 'g2', pgn: '[White "C"]\n\n1. d4 *' })
    const plain = await exportPgn([game, other])
    expect(splitPgn(plain)).toHaveLength(2)
    expect(plain).not.toContain('Annotator')
    const parts = splitPgn(await exportPgn([game, other], { reviews: new Map([['g1', review]]) }))
    expect(parts.map((part) => part.includes('Annotator'))).toEqual([true, false])
  })

  it('does not take the address away before the download has read it', () => {
    vi.useFakeTimers()
    const revoke = vi.fn()
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: () => 'blob:x', revokeObjectURL: revoke }))
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    downloadText('a.pgn', 'x')
    expect(click).toHaveBeenCalledOnce()
    vi.advanceTimersByTime(1000)
    expect(revoke).not.toHaveBeenCalled()
    vi.advanceTimersByTime(60_000)
    expect(revoke).toHaveBeenCalledWith('blob:x')
    click.mockRestore()
    vi.unstubAllGlobals()
    vi.useRealTimers()
  })
})

describe('what a source file says is kept', () => {
  it('keeps evaluations, arrows and clocks through a round trip, unbroken by line wrapping', () => {
    const text = `1. e4 {[%eval 0.3,20][%clk 0:03:00] [%csl Ge4,Gd4] fine} e5 {[%eval #-4]} ${'2. Nf3 {[%clk 0:02:59]} Ng8f6 {[%clk 0:02:59]}'.replace('Ng8f6', 'Nc6')} *`
    const first = parsePgn(text)
    const written = toPgn(first)
    expect(parsePgn(written).nodes).toEqual(first.nodes)
    expect(mainline(first).slice(1, 3).map(sourceEval)).toEqual([cp(30), { kind: 'mate', moves: 4, winner: 'b' }])
    expect(mainline(first)[1]!.comment).toBe('fine')
    for (const command of written.match(/\[%\w+/g)!) expect(written).toMatch(new RegExp(`${command.replace('[', '\\[')} [^\\n\\]]+\\]`))
  })

  it('reads the encodings chess programs write', () => {
    const latin = Uint8Array.from('Müller é', (char) => char.charCodeAt(0))
    expect(decodePgn(latin)).toBe('Müller é')
    expect(decodePgn(new TextEncoder().encode('\uFEFFMüller 羽生'))).toBe('Müller 羽生')
    const wide = new Uint8Array([0xff, 0xfe, ...[...'Aé'].flatMap((char) => [char.charCodeAt(0) & 255, char.charCodeAt(0) >> 8])])
    expect(decodePgn(wide)).toBe('Aé')
    expect(decodePgn(new Uint8Array())).toBe('')
  })
})

describe('reading a file in slices', () => {
  const entry = (name: string, body: string) => `[Event "x"]\n[White "${name}"]\n[Black "Z"]\n[Date "2026.05.01"]\n\n${body}\n\n`
  const file = entry('A', '1. e4 {[%eval 0.2]} *') + entry('B', '1. e5 *') + entry('C', '1. d4 {never closed') + entry('D', '1. c4 *') + entry('E', '*')

  it('imports the good games and names the broken ones', async () => {
    const names: string[] = []
    const report = await readPgnFile(file, { onGames: (games) => void names.push(...games.map((tree) => tree.headers.White!)) })
    expect(names).toEqual(['A', 'D'])
    expect(report).toMatchObject({ total: 5, read: 5, withEvals: 1 })
    expect(report.errors.map((error) => [error.index, error.title])).toEqual([[2, 'B vs Z, 2026.05.01'], [3, 'C vs Z, 2026.05.01'], [5, 'E vs Z, 2026.05.01']])
    expect(report.errors[0]!.message).toMatch(/e5 is not legal/)
    expect(report.errors[1]!.message).toMatch(/never closed/)
    expect(report.errors[2]!.message).toMatch(/no moves/)
  })

  it('says how many games were beyond the limit, and stops when told', async () => {
    const many = entry('A', '1. e4 *').repeat(6)
    const batches: number[] = []
    expect(await readPgnFile(many, { limit: 4, batch: 3, onGames: (games) => void batches.push(games.length) })).toMatchObject({ total: 6, read: 4 })
    expect(batches).toEqual([3, 1])
    const controller = new AbortController()
    const report = await readPgnFile(many, { batch: 1, signal: controller.signal, onGames: () => controller.abort() })
    expect(report.read).toBe(1)
  })
})
