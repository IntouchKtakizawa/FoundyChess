import { describe, expect, it } from 'vitest'
import { reviewByGame } from '@/features/stats/aggregate'
import {
  byControl,
  controlKey,
  controlOptions,
  errorsByPace,
  errorsByTimeLeft,
  forfeits,
  gameClocks,
  gameTime,
  inTimeTrouble,
  ownClock,
  paceLimits,
  parseControl,
  quantile,
  readClocks,
  timeByMove,
  timeByPhase,
  timeForfeit,
  timeLeft,
  timeTrouble,
} from '@/features/stats/time'
import type { ReviewedMove, StoredGame } from '@/types'
import { reviewedMove, storedGame, storedReview } from '../helpers'

const clk = (seconds: number | null) => {
  if (seconds === null) return ''
  const pad = (value: number) => String(value).padStart(2, '0')
  return ` {[%clk ${Math.floor(seconds / 3600)}:${pad(Math.floor((seconds % 3600) / 60))}:${pad(seconds % 60)}]}`
}
const CYCLE = ['Nf3', 'Nf6', 'Ng1', 'Ng8']
/** Knights go out and back, with the given clocks after each move of White and Black. */
function knights(white: (number | null)[], black: (number | null)[] = [], tags = ''): string {
  const parts: string[] = []
  for (let i = 0; i < white.length + black.length; i += 1) {
    const list = i % 2 ? black : white
    if (Math.floor(i / 2) >= list.length) break
    parts.push(`${i % 2 ? '' : `${i / 2 + 1}. `}${CYCLE[i % 4]}${clk(list[Math.floor(i / 2)]!)}`)
  }
  return `${tags}\n\n${parts.join(' ')} *`
}
let id = 0
const game = (pgn: string, change: Partial<StoredGame> = {}) => storedGame({ id: `t${(id += 1)}`, source: 'pgn', timeControl: '60+0', pgn, ...change })
const spent = (item: StoredGame) => ownClock(gameClocks(item))?.moves.map((move) => move.spent)

describe('parseControl', () => {
  it('reads increments, stages and decimals', () => {
    expect(parseControl('180+2')).toEqual([{ moves: null, seconds: 180, increment: 2 }])
    expect(parseControl('60+0.5')).toEqual([{ moves: null, seconds: 60, increment: 0.5 }])
    expect(parseControl('40/5400+30:1800+30')).toEqual([
      { moves: 40, seconds: 5400, increment: 30 },
      { moves: null, seconds: 1800, increment: 30 },
    ])
  })
  it('refuses correspondence and controls without a playable clock', () => {
    for (const tag of [undefined, '', '-', '?', '1/86400', '*180', '0+1', 'blitz']) expect(parseControl(tag)).toBeNull()
  })
})

describe('time spent on a move', () => {
  it('is the drop of the own clock plus the increment, without the first move', () => {
    // 60 to 62-? : 60 -> 55 with +2 is 7 s, 55 -> 57 with +2 is 0 s.
    expect(spent(game(knights([60, 55, 57], [60, 50, 40]), { timeControl: '60+2' }))).toEqual([null, 7, 0])
    expect(spent(game(knights([60, 55, 57], [60, 50, 40]), { timeControl: '60+2', userSide: 'b' }))).toEqual([null, 12, 12])
  })
  it('does not charge a gap to the move after it', () => {
    expect(spent(game(knights([60, 55, null, 40, 38], [60, 60, 60, 60])))).toEqual([null, 5, null, null, 2])
  })
  it('takes a small gain as no time and a large one as unknown', () => {
    // 50 to 51 is rounding or lag compensation. 51 to 66 means somebody added time.
    expect(spent(game(knights([55, 50, 51, 66, 60], [60, 60, 60, 60])))).toEqual([null, 5, 0, null, 6])
  })
  it('knows the time added at the end of a stage', () => {
    // Two moves in 100 s, then 60 s more. 90 to 130 is 90 + 60 - 130 = 20 s.
    const item = game(knights([95, 90, 130, 100], [90, 90, 90]), { timeControl: '2/100:60' })
    expect(spent(item)).toEqual([null, 5, 20, 30])
  })
  it('adds the bonus on the last move of the stage too', () => {
    expect(spent(game(knights([95, 145, 130], [90, 90]), { timeControl: '2/100:60' }))).toEqual([null, 10, 15])
  })
  it('leaves out a think that may include the time added at the control', () => {
    // 20 minutes used on move 3, then 15 minutes added: the clock shows 20:00 after 25:00.
    const item = storedGame({ timeControl: '3/5400:900', plies: 6, pgn: '1. e4 {[%clk 1:00:00]} e5 {[%clk 1:00:00]} 2. Nf3 {[%clk 0:25:00]} Nc6 {[%clk 0:59:00]} 3. Bb5 {[%clk 0:20:00]} a6 {[%clk 1:13:00]} 1-0' })
    const { w, b } = gameClocks(item).sides!
    expect(w.moves.map((move) => move.spent)).toEqual([null, 2100, null])
    expect(b.moves.map((move) => move.spent)).toEqual([null, 60, 60])
  })

  it('halves the start and drops the increment after a Lichess berserk', () => {
    const item = game(knights([90, 80], [180, 180]), { source: 'lichess', timeControl: '180+2' })
    expect(ownClock(gameClocks(item))).toMatchObject({ start: 90, increment: 0, berserk: true })
    expect(spent(item)).toEqual([null, 10])
    expect(ownClock(gameClocks({ ...item, source: 'pgn' }))).toMatchObject({ start: 180, berserk: false })
  })
  it('takes side and move number from the position, not from the order', () => {
    const fen = '[FEN "rnbqkbnr/pppppppp/8/8/8/5N2/PPPPPPPP/RNBQKB1R b KQkq - 1 15"]'
    const item = game(`${fen}\n\n15... Nf6 {[%clk 0:00:50]} 16. Ng1 {[%clk 0:00:40]} Ng8 {[%clk 0:00:45]} *`, { userSide: 'b' })
    expect(ownClock(gameClocks(item))!.moves).toMatchObject([
      { ply: 1, move: 15, after: 50, spent: null, phase: 'middlegame' },
      { ply: 3, move: 16, before: 50, after: 45, spent: 5 },
    ])
  })
})

describe('games without usable clocks', () => {
  it('says why', () => {
    const timed = knights([60, 55], [60, 55])
    expect(gameClocks(game(timed)).status).toBe('ok')
    expect(gameClocks(game(knights([null, null], [null, null]))).status).toBe('none')
    expect(gameClocks(game(timed, { timeControl: '1/86400', speed: 'correspondence' })).status).toBe('control')
    expect(gameClocks(game(timed, { timeControl: undefined })).status).toBe('control')
    expect(gameClocks(game('1. e4 e5 2. Ke7')).status).toBe('unreadable')
    // Tagged in minutes, played in seconds.
    expect(gameClocks(game(knights([5400, 5300], [5400, 5300]), { timeControl: '90+30' })).status).toBe('mismatch')
  })
  it('has nothing to say without a known side', () => {
    const item = gameClocks(game(knights([60, 55], [60, 55]), { userSide: null }))
    expect(ownClock(item)).toBeNull()
    expect(gameTime(item)).toBeNull()
    expect(timeTrouble([item])).toMatchObject({ games: 0, trouble: 0, share: null })
    expect(timeByMove([], 'seconds').every((row) => row.median === null)).toBe(true)
  })
  it('stops reading when the page no longer needs it', async () => {
    const games = [game(knights([60, 55], [60, 55])), game('broken [', {})]
    expect((await readClocks(games, new AbortController().signal))?.map((item) => item.game.id)).toEqual(games.map((item) => item.id))
  })
})

describe('quantile', () => {
  it('interpolates between ranks', () => {
    expect(quantile([], 0.5)).toBeNull()
    expect(quantile([4, 1, 3, 2], 0.5)).toBe(2.5)
    expect(quantile([1, 2, 3, 4, 5], 0.25)).toBe(2)
  })
})

/** Five games in which White used 1, 2, 3, 4 and 5 seconds on move 2. */
const five = [59, 58, 57, 56, 55].map((left) => gameClocks(game(knights([60, left], [60, 30]))))

describe('time by move', () => {
  it('gives the median and the middle half once five games reach the move', () => {
    const rows = timeByMove(five, 'seconds')
    expect(rows).toHaveLength(41)
    expect(rows[0]).toMatchObject({ move: 1, games: 0, median: null })
    expect(rows[1]).toEqual({ move: 2, games: 5, moves: 5, median: 3, low: 2, high: 4 })
    expect(timeByMove(five, 'share')[1]!.median).toBeCloseTo(3 / 60)
    expect(timeByMove(five.slice(1), 'seconds')[1]).toMatchObject({ games: 4, median: null })
  })
  it('puts every move after 40 in one group', () => {
    const long = Array.from({ length: 5 }, () => gameClocks(game(knights(Array.from({ length: 43 }, (_, i) => 300 - i), Array.from({ length: 42 }, () => 300)), { timeControl: '300+0' })))
    expect(timeByMove(long, 'seconds')[40]).toEqual({ move: 41, games: 5, moves: 15, median: 1, low: 1, high: 1 })
  })
  it('measures phases by their share of the time used', () => {
    const [opening, middlegame] = timeByPhase(five, 'seconds')
    expect(opening).toEqual({ phase: 'opening', moves: 5, games: 5, median: 3, share: 1 })
    expect(middlegame).toMatchObject({ moves: 0, median: null, share: null })
  })
})

describe('time left', () => {
  it('compares both players over the same games', () => {
    const [second, third] = timeLeft(five, [2, 3])
    expect(second).toEqual({ move: 2, games: 5, you: 57 / 60, opponent: 0.5 })
    expect(third).toEqual({ move: 3, games: 0, you: null, opponent: null })
  })
  it('leaves out games where one clock is missing', () => {
    expect(timeLeft([...five.slice(1), gameClocks(game(knights([60, 50], [60, null])))], [2])[0]).toMatchObject({ games: 4, you: null })
  })
})

describe('errors by pace and time left', () => {
  it('sets limits from the time control', () => {
    expect(paceLimits({ start: 300, increment: 0 })).toEqual({ quick: 3.75, long: 22.5 })
    expect(paceLimits({ start: 180, increment: 2 })).toEqual({ quick: 3.25, long: 19.5 })
    expect(paceLimits({ start: 60, increment: 0 })).toEqual({ quick: 1, long: 4.5 })
  })
  it('counts reviewed choices only, and rates need twenty of them', () => {
    // 100 s: 2.5 s a move, so quick is up to 1.25 s and long from 7.5 s. One second a move, then 10 s on move 26.
    const white = [100, ...Array.from({ length: 24 }, (_, i) => 99 - i), 66]
    const item = game(knights(white, Array.from({ length: 25 }, () => 100)), { id: 'pace', timeControl: '100+0' })
    const uci = ['g1f3', 'g8f6', 'f3g1', 'f6g8']
    const moves = Array.from({ length: 51 }, (_, i): ReviewedMove => reviewedMove({ ply: i + 1, side: i % 2 ? 'b' : 'w', uci: uci[i % 4]!, classification: 'best' }))
    moves[2] = { ...moves[2]!, isTheory: true }
    moves[4] = { ...moves[4]!, weight: 0 }
    moves[6] = { ...moves[6]!, uci: 'a2a3' }
    moves[8] = { ...moves[8]!, classification: 'blunder' }
    moves[10] = { ...moves[10]!, classification: 'inaccuracy' }
    // Method 1 stored a missed chance as a flag next to the class.
    moves[12] = { ...moves[12]!, classification: 'inaccuracy', missedOpportunity: true }
    moves[50] = { ...moves[50]!, classification: 'mistake' }
    const reviews = reviewByGame([storedReview({ gameId: 'pace', moves })])
    const clocks = [gameClocks(item)]
    expect(errorsByPace(clocks, reviews)).toEqual([
      { pace: 'quick', moves: 24, judged: 21, errors: 2, rate: 2 / 21 },
      { pace: 'normal', moves: 0, judged: 0, errors: 0, rate: null },
      { pace: 'long', moves: 1, judged: 1, errors: 1, rate: null },
    ])
    expect(errorsByPace(clocks, new Map())[0]).toMatchObject({ moves: 24, judged: 0, rate: null })
    expect(errorsByTimeLeft(clocks, reviews)[0]).toMatchObject({ id: 'over50', moves: 25, judged: 22, errors: 3, rate: 3 / 22 })
  })
  it('uses the clock before the move for the band', () => {
    const item = gameClocks(game(knights([60, 30, 15, 6, 5, 4], [60, 60, 60, 60, 60])))
    // Before each timed move: 60, 30, 15, 6 and 5 of 60 seconds.
    expect(errorsByTimeLeft([item], new Map()).map((row) => row.moves)).toEqual([1, 2, 1, 1])
  })
})

describe('time trouble and losses on time', () => {
  const tag = (text: string) => `[Termination "${text}"]`
  it('reads the wording of both sites', () => {
    const end = (text: string, change: Partial<StoredGame>) => timeForfeit(gameClocks(game(knights([60, 40], [60, 40], tag(text)), change)))
    expect(end('Time forfeit', { result: '0-1' })).toBe('lost')
    expect(end('Time forfeit', { result: '1-0' })).toBe('won')
    expect(end('Ben won on time', { result: '0-1' })).toBe('lost')
    expect(end('Game drawn by timeout vs insufficient material', { result: '1/2-1/2' })).toBe('drawn')
    expect(end('Ben won by resignation', { result: '0-1' })).toBeNull()
    expect(end('Time forfeit', { result: '*' })).toBeNull()
    expect(timeForfeit(gameClocks(game(knights([60, 1], [60, 40]), { result: '0-1' })))).toBeNull()
  })
  it('compares the score with and without time trouble', () => {
    const low = Array.from({ length: 5 }, (_, i) => gameClocks(game(knights([60, 5], [60, 40]), { result: i ? '0-1' : '1-0' })))
    const calm = Array.from({ length: 5 }, () => gameClocks(game(knights([60, 6], [60, 40]), { result: '1-0' })))
    const flagged = gameClocks(game(knights([60, 40], [60, 40], tag('Time forfeit')), { result: '0-1' }))
    const open = gameClocks(game(knights([60, 5], [60, 40]), { result: '*' }))
    expect(inTimeTrouble(calm[0]!)).toBe(false)
    expect(inTimeTrouble(flagged)).toBe(true)
    const out = timeTrouble([...low, ...calm, flagged, open])
    expect(out).toMatchObject({ games: 12, trouble: 7, share: 7 / 12 })
    expect(out.with).toMatchObject({ games: 6, win: 1, loss: 5, score: 1 / 6 })
    expect(out.without).toMatchObject({ games: 5, score: 1 })
    expect(timeTrouble(calm.slice(1)).without.score).toBeNull()
    expect(forfeits([...low, flagged])).toEqual({ tagged: 1, lost: 1, won: 0, drawn: 0 })
  })
})

describe('time controls', () => {
  it('keeps every control apart, the most played first', () => {
    const blitz = gameClocks(game(knights([300, 280], [300, 290]), { timeControl: '300+0' }))
    const list = [blitz, ...five]
    expect(controlOptions(list)).toEqual([
      { key: '60+0', label: '1+0', games: 5 },
      { key: '300+0', label: '5+0', games: 1 },
    ])
    const [bullet, slow] = byControl(list)
    expect(bullet).toMatchObject({ median: 3, results: { games: 5, score: 1 }, left: { move: 20, games: 0 } })
    expect(slow).toMatchObject({ median: null, results: { games: 1, score: null } })
  })
  it('treats both spellings of a control without increment as one', () => {
    const list = ['600', '600+0'].map((timeControl) => gameClocks(game(knights([600, 590], [600, 590]), { timeControl })))
    expect(controlOptions(list)).toEqual([{ key: '600+0', label: '10+0', games: 2 }])
    expect(byControl(list)).toHaveLength(1)
    expect(controlKey('40/5400+30:1800+30')).toBe('40/5400+30:1800+30')
    expect(controlKey('1/86400')).toBeNull()
  })
  it('sums up one game', () => {
    expect(gameTime(gameClocks(game(knights([60, 55, 40, 38], [60, 60, 60]))))).toMatchObject({ start: 60, used: 22, median: 5, timed: 3, longest: { move: 3, spent: 15 }, left: 38 / 60 })
  })
})
