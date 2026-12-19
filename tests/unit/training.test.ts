import { describe, expect, it } from 'vitest'
import { checkFen, positionStatus, sideToMove, START_FEN } from '@/features/chess/position'
import { LibraryIndex } from '@/features/openings/explorer'
import { OpeningBook, type BookData } from '@/features/openings/book'
import { BOX_DAYS, createLine, isDue, linePositions, ownMoves, scheduleLine } from '@/features/openings/repertoire'
import { PuzzleLibrary } from '@/features/puzzles/data'
import { startPuzzle } from '@/features/puzzles/session'
import { checkCalculation, extendLine } from '@/features/training/calculation'
import { endgameFen, judgeEndgame, playEndgame, retryLastMove, startEndgame } from '@/features/training/endgameGame'
import { ENDGAMES, endgameById, HOLD_MOVES } from '@/features/training/endgames'
import { mistakeExercises } from '@/features/training/mistakes'
import { tablebaseVerdict } from '@/features/training/tablebase'
import { fetchExplorer, totalOf } from '@/features/openings/explorer'
import { readData, respond, reviewedMove, storedGame, storedReview } from '../helpers'

describe('endgame lessons', () => {
  it('are legal, unfinished, and start with the player to move', () => {
    for (const item of ENDGAMES) {
      expect(checkFen(item.fen).ok, item.id).toBe(true)
      expect(positionStatus([item.fen]).over, item.id).toBe(false)
      expect(sideToMove(item.fen), item.id).toBe(item.side)
    }
    expect(new Set(ENDGAMES.map((item) => item.id)).size).toBe(ENDGAMES.length)
  })

  const custom = (fen: string, change = {}) => startEndgame({ ...endgameById('mate-queen')!, fen, ...change })

  it('succeed with checkmate and fail with stalemate', () => {
    expect(playEndgame(custom('k7/8/1K6/8/8/8/8/7Q w - - 0 1'), 'Qh8#')?.outcome?.success).toBe(true)
    expect(playEndgame(custom('k7/8/K7/8/8/8/8/1Q6 w - - 0 1'), 'Qb6')?.outcome).toMatchObject({ success: false })
    expect(playEndgame(custom('k7/8/K7/8/8/8/8/1Q6 w - - 0 1', { goal: 'draw' }), 'Qb6')?.outcome?.success).toBe(true)
  })

  it('end once a pawn has promoted safely, not when the new queen is taken', () => {
    const promote = (fen: string, reply: string) => playEndgame(playEndgame(custom(fen, { until: 'queen' }), 'e8=Q')!, reply)!
    expect(promote('8/k3P3/8/8/8/8/8/4K3 w - - 0 1', 'Kb7').outcome?.success).toBe(true)
    expect(promote('8/3kP3/8/8/8/8/8/4K3 w - - 0 1', 'Kxe8').outcome).toMatchObject({ success: false })
  })

  it('report a lost win or draw at once, and allow another try', () => {
    const state = playEndgame(startEndgame(endgameById('mate-queen')!), 'Qd7+')!
    expect(judgeEndgame(state, 'win').outcome).toBeNull()
    expect(judgeEndgame(state, null).outcome).toBeNull()
    const failed = judgeEndgame(state, 'draw')
    expect(failed.outcome?.success).toBe(false)
    expect(endgameFen(retryLastMove(failed))).toBe(endgameById('mate-queen')!.fen)
  })

  it('count a defence as held after enough moves', () => {
    let state = startEndgame(endgameById('hold-wrong-bishop')!)
    for (let move = 1; move <= HOLD_MOVES; move += 1) {
      const own = playEndgame(state, sideKing(endgameFen(state)))!
      state = judgeEndgame({ ...own, outcome: null }, 'draw')
      if (move < HOLD_MOVES) state = { ...playEndgame(state, state.moves.length % 4 === 1 ? 'Bd3' : 'Be2')!, outcome: null }
    }
    expect(state.outcome).toMatchObject({ success: true })
  })
  const sideKing = (fen: string) => (fen.startsWith('7k') ? 'Kg8' : 'Kh8')
})

describe('tablebase', () => {
  const verdict = (category: string, side: 'w' | 'b') => tablebaseVerdict(ENDGAMES[0]!.fen, side, undefined, (async () => respond({ category })) as unknown as typeof fetch)
  it('translates results to the player’s side', async () => {
    expect(await verdict('win', 'w')).toBe('win')
    expect(await verdict('win', 'b')).toBe('loss')
    expect(await verdict('loss', 'b')).toBe('win')
    expect(await verdict('cursed-win', 'w')).toBe('draw')
    expect(await verdict('unknown', 'w')).toBeNull()
  })
  it('stays silent when the service is unreachable', async () => {
    const down = (async () => { throw new TypeError('offline') }) as unknown as typeof fetch
    expect(await tablebaseVerdict(ENDGAMES[0]!.fen, 'w', undefined, down)).toBeNull()
  })
})

describe('calculation', () => {
  it('compares a typed line with the solution', async () => {
    const library = new PuzzleLibrary(async (path) => readData(path))
    const puzzle = (await library.band(1400)).find((item) => item.moves.length === 6)!
    const { fen } = startPuzzle(puzzle)
    const full = puzzle.moves.slice(1).reduce<string[]>((line, move) => extendLine(fen, line, move)!, [])
    expect(checkCalculation(puzzle, full)).toMatchObject({ success: true, matched: 3, own: 3 })
    expect(checkCalculation(puzzle, full.slice(0, 2))).toMatchObject({ success: false, matched: 1 })
    expect(checkCalculation(puzzle, ['Kh1', ...full.slice(1)])).toMatchObject({ success: false, matched: 0 })
    expect(extendLine(START_FEN, ['e4'], 'e4')).toBeNull()
  })
})

describe('mistake collection', () => {
  it('takes only the user’s own serious errors, unsolved first', () => {
    const games = [storedGame({ id: 'g1', playedAt: 1 }), storedGame({ id: 'g2', playedAt: 2, userSide: 'b' }), storedGame({ id: 'g3', userSide: null })]
    const moves = [reviewedMove(), reviewedMove({ ply: 2, side: 'b', classification: 'blunder' }), reviewedMove({ ply: 3, classification: 'inaccuracy' })]
    const reviews = games.map((game) => storedReview({ id: game.id, gameId: game.id, moves }))
    const ids = (sessions = [] as Parameters<typeof mistakeExercises>[2]) => mistakeExercises(games, reviews, sessions).map((item) => item.id)
    expect(ids()).toEqual(['g2:2', 'g1:1'])
    expect(ids([{ id: 's', updatedAt: 1, kind: 'mistake', refId: 'g2:2', success: true, at: 1 }])).toEqual(['g1:1', 'g2:2'])
  })
})

describe('repertoire', () => {
  const line = createLine('b', 'Sicilian', ['e4', 'c5', 'Nf3', 'd6'], 'B50', 0)
  it('drills the right moves', () => {
    expect(ownMoves(line)).toEqual([1, 3])
    expect(linePositions(line.moves)).toHaveLength(5)
  })
  it('spaces out known lines and resets failed ones', () => {
    const day = 86_400_000
    let next = line
    for (let box = 1; box < BOX_DAYS.length; box += 1) {
      next = scheduleLine(next, true, 0)
      expect(next.dueAt).toBe(BOX_DAYS[box]! * day)
    }
    expect(scheduleLine(next, true, 0).box).toBe(BOX_DAYS.length - 1)
    expect(isDue(next, day)).toBe(false)
    expect(isDue(scheduleLine(next, false, day), day)).toBe(true)
  })
})

describe('openings', () => {
  const book = new OpeningBook(readData<BookData>('data/openings.json'))
  it('names positions, also after a transposition', () => {
    expect(book.classify(linePositions(['e4', 'c5']))).toMatchObject({ eco: 'B20', name: 'Sicilian Defense' })
    expect(book.classify(linePositions(['Nf3', 'd5', 'c4', 'e6', 'd4', 'Nf6', 'Nc3']))?.name).toMatch(/Queen's Gambit Declined/)
    expect(book.search('najdorf').length).toBeGreaterThan(5)
    expect(book.search('C50').every((item) => item.eco === 'C50')).toBe(true)
    expect(book.continuations(START_FEN).map((move) => move.san)).toContain('e4')
  })

  it('counts library results from real games only', () => {
    const index = new LibraryIndex()
    index.add({ pgn: '1. e4 e5 2. Nf3 1-0', result: '1-0' })
    index.add({ pgn: '1. e4 c5 1/2-1/2', result: '1/2-1/2' })
    index.add({ pgn: '1. d4 d5 *', result: '*' })
    index.add({ pgn: 'broken (', result: '0-1' })
    const start = index.lookup(START_FEN)
    expect(start).toMatchObject({ white: 1, draws: 1, black: 0 })
    expect(start.moves).toEqual([{ san: 'e4', white: 1, draws: 1, black: 0 }])
    expect(totalOf(index.lookup(linePositions(['d4'])[1]!))).toBe(0)
  })

  it('counts a repeated position once per game', () => {
    const index = new LibraryIndex()
    index.add({ pgn: '1. Nf3 Nf6 2. Ng1 Ng8 3. Nf3 Nf6 4. Ng1 Ng8 1/2-1/2', result: '1/2-1/2' })
    expect(totalOf(index.lookup(START_FEN))).toBe(1)
  })

  it('asks for a sign-in for the player dataset and labels errors', async () => {
    const reply = (status: number, body: unknown = {}) => (async () => respond(body, status)) as unknown as typeof fetch
    await expect(fetchExplorer('lichess', 'x1', null, undefined, reply(401))).rejects.toMatchObject({ code: 'sign-in' })
    await expect(fetchExplorer('masters', 'x2', null, undefined, reply(500))).rejects.toMatchObject({ code: 'network' })
    const ok = { white: 1, draws: 0, black: 0, moves: [{ uci: 'e2e4', san: 'e4', averageRating: 2500, white: 1, draws: 0, black: 0 }] }
    expect((await fetchExplorer('masters', 'x3', null, undefined, reply(200, ok))).moves).toEqual([{ san: 'e4', white: 1, draws: 0, black: 0 }])
  })
})
