import { describe, expect, it } from 'vitest'
import { PUZZLE_THEMES, PuzzleLibrary } from '@/features/puzzles/data'
import { nextLevel, puzzleProgress, puzzlesToRetry, START_LEVEL } from '@/features/puzzles/level'
import { answer, expectedMove, explainPuzzle, solutionPositions, startPuzzle } from '@/features/puzzles/session'
import { attempt, readData } from '../helpers'

const library = () => new PuzzleLibrary(async (path) => readData(path))
const DAY = 86_400_000

describe('puzzle files', () => {
  it('contain only puzzles whose whole solution is legal', async () => {
    const data = library()
    const bands = await data.bands()
    const ids = new Set<string>()
    const broken: string[] = []
    let total = 0
    for (const band of bands) {
      const puzzles = await data.band(band.start)
      expect(puzzles).toHaveLength(band.count)
      for (const puzzle of puzzles) {
        total += 1
        ids.add(puzzle.id)
        if (puzzle.moves.length % 2 !== 0 || solutionPositions(puzzle).length !== puzzle.moves.length) broken.push(puzzle.id)
        if (puzzle.rating < band.start || puzzle.rating >= band.start + 200) broken.push(`${puzzle.id} rating`)
      }
    }
    expect(broken).toEqual([])
    expect(ids.size).toBe(total)
    expect(total).toBeGreaterThan(9000)
  }, 60_000)

  it('cover every theme offered in the menu', async () => {
    const bands = await library().bands()
    for (const theme of PUZZLE_THEMES) expect(bands.reduce((sum, band) => sum + (band.themes[theme.id] ?? 0), 0), theme.id).toBeGreaterThan(100)
  })
})

describe('choosing a puzzle', () => {
  it('picks near the requested rating, with the theme, and never a seen one', async () => {
    const data = library()
    const seen = new Set<string>()
    for (let i = 0; i < 40; i += 1) {
      const puzzle = (await data.pick({ target: 1500, theme: 'pin', seen, random: () => 0 }))!
      expect(seen.has(puzzle.id)).toBe(false)
      expect(puzzle.themes).toContain('pin')
      expect(Math.abs(puzzle.rating - 1500)).toBeLessThan(200)
      seen.add(puzzle.id)
    }
  })

  it('moves on to other bands and finally reports that nothing is left', async () => {
    const row = (id: string, rating: number) => [id, '8/8/8/8/8/8/8/8 w - - 0 1', 'e2e4 e7e5', rating, 'pin']
    const files: Record<string, unknown> = {
      'data/puzzles/index.json': { bands: [{ start: 400, count: 1, themes: { pin: 1 } }, { start: 2000, count: 1, themes: { pin: 1 } }] },
      'data/puzzles/400.json': [row('low', 450)],
      'data/puzzles/2000.json': [row('high', 2050)],
    }
    const data = new PuzzleLibrary(async (path) => files[path] as never)
    expect((await data.pick({ target: 500, theme: 'pin', seen: new Set(['low']) }))?.id).toBe('high')
    expect(await data.pick({ target: 500, theme: 'pin', seen: new Set(['low', 'high']) })).toBeNull()
    expect(await data.pick({ target: 500, theme: 'fork', seen: new Set() })).toBeNull()
  })

  it('gives one daily puzzle per date and does not repeat within a year', async () => {
    const data = library()
    expect((await data.daily('2026-12-19')).id).toBe((await library().daily('2026-12-19')).id)
    const ids = new Set<string>()
    for (let day = 0; day < 365; day += 1) ids.add((await data.daily(new Date(Date.UTC(2026, 0, 1) + day * DAY).toISOString().slice(0, 10))).id)
    expect(ids.size).toBe(365)
  })

  it('can load again after a failed download', async () => {
    let fail = true
    const data = new PuzzleLibrary(async (path) => {
      if (fail) throw new Error('offline')
      return readData(path)
    })
    await expect(data.bands()).rejects.toThrow('offline')
    await expect(data.band(400)).rejects.toThrow('offline')
    fail = false
    expect((await data.band(400)).length).toBeGreaterThan(0)
  })
})

describe('solving', () => {
  // White threatens mate on the back rank; Ra8 and Re8 both give mate.
  const twoMates = { id: 't', fen: '6k1/5ppp/8/8/8/2p5/5PPP/R3R1K1 b - - 0 1', moves: ['c3c2', 'a1a8'], rating: 600, themes: ['mate'] }

  it('plays the reply and finishes on the last move', async () => {
    const puzzle = (await library().band(1400)).find((item) => item.moves.length === 4)!
    let state = startPuzzle(puzzle)
    expect(state.status).toBe('playing')
    state = answer(state, expectedMove(state)!)
    expect(state).toMatchObject({ status: 'playing', step: 3 })
    state = answer(state, expectedMove(state)!)
    expect(state.status).toBe('solved')
  })

  it('accepts a different mate, fails a wrong move, ignores an illegal one', () => {
    const start = startPuzzle(twoMates)
    expect(answer(start, 'e1e8').status).toBe('solved')
    expect(answer(start, 'h2h3')).toMatchObject({ status: 'failed', wrongMove: 'h2h3' })
    expect(answer(start, 'a1b8')).toBe(start)
  })

  it('explains the solution with its real moves', () => {
    expect(explainPuzzle(twoMates).join(' ')).toContain('Ra8#')
  })
})

describe('puzzle level', () => {
  it('rises for solving, falls for failing, and moves more against harder puzzles', () => {
    const solved = { solved: true, usedHint: false }
    expect(nextLevel(1000, 1000, solved, 50)).toBe(1010)
    expect(nextLevel(1000, 1000, { solved: false, usedHint: false }, 50)).toBe(990)
    expect(nextLevel(1000, 1400, solved, 50)).toBeGreaterThan(nextLevel(1000, 1000, solved, 50))
    expect(nextLevel(1000, 1000, solved, 0)).toBe(1020)
    expect(nextLevel(1500, 800, { solved: true, usedHint: true }, 50)).toBe(1500)
  })

  it('counts streaks from first tries only', () => {
    const list = [attempt(), attempt(), attempt({ solved: false }), attempt(), attempt({ rated: false, solved: false }), attempt({ levelAfter: 1044 })]
    expect(puzzleProgress(list)).toMatchObject({ streak: 2, bestStreak: 2, rated: 5, solved: 4, level: 1044 })
    expect(puzzleProgress([]).level).toBe(START_LEVEL)
  })

  it('keeps the daily streak alive until the day is over', () => {
    const now = new Date(2026, 11, 19, 12).getTime()
    const daily = (ago: number) => attempt({ mode: 'daily', attemptedAt: now - ago * DAY })
    expect(puzzleProgress([daily(1), daily(2)], now).dailyStreak).toBe(2)
    expect(puzzleProgress([daily(0), daily(1), daily(3)], now).dailyStreak).toBe(2)
    expect(puzzleProgress([daily(2)], now).dailyStreak).toBe(0)
  })

  it('offers failed puzzles until they are solved', () => {
    const list = [attempt({ puzzleId: 'x', solved: false }), attempt({ puzzleId: 'y', solved: false }), attempt({ puzzleId: 'x', rated: false })]
    expect(puzzlesToRetry(list).map((item) => item.puzzleId)).toEqual(['y'])
  })
})
