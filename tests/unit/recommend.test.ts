import { describe, expect, it } from 'vitest'
import { createLine } from '@/features/openings/repertoire'
import { clockTimes, timeBefore } from '@/features/training/clocks'
import { ENDGAMES } from '@/features/training/endgames'
import { matchesFilter, mistakeExercises, mistakeQueue, mistakeRecall, mistakesLink, NO_FILTER, readFilter } from '@/features/training/mistakes'
import { RECOMMEND, trainingPlan, type TrainingData } from '@/features/training/recommend'
import type { ReviewedMove, StoredGame, TrainingSession } from '@/types'
import { attempt, reviewedMove, storedGame, storedReview } from '../helpers'

const DAY = 86_400_000
const NOW = 100 * DAY
const FULL = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 30'
const ENDING = '4k3/8/8/8/8/8/4P3/4K3 w - - 0 40'
const fine = (change: Partial<ReviewedMove> = {}) => reviewedMove({ classification: 'best', loss: 0, score: { kind: 'cp', cp: 0 }, ...change })
const slip = (change: Partial<ReviewedMove> = {}) => reviewedMove({ classification: 'mistake', loss: 0.2, score: { kind: 'cp', cp: 0 }, ...change })
const session = (refId: string, success: boolean, at: number, kind: TrainingSession['kind'] = 'mistake'): TrainingSession => ({ id: `${refId}-${at}`, updatedAt: at, kind, refId, success, at })

/** One reviewed game per list of moves, with the user as White unless changed. */
function build(moves: ReviewedMove[][], change: (index: number) => Partial<StoredGame> = () => ({})): TrainingData {
  const games = moves.map((_, index) => storedGame({ id: `g${index}`, playedAt: (index + 1) * DAY, ...change(index) }))
  return { games, reviews: moves.map((list, index) => storedReview({ id: `g${index}`, gameId: `g${index}`, startScore: { kind: 'cp', cp: 0 }, moves: list })), attempts: [], lines: [], sessions: [] }
}
const times = <T,>(count: number, make: (index: number) => T) => Array.from({ length: count }, (_, index) => make(index))
const ids = (data: TrainingData) => trainingPlan(data, NOW).items.map((item) => item.id)

describe('too little data', () => {
  it('recommends nothing and says what is missing', () => {
    const plan = trainingPlan({ games: [], reviews: [], attempts: [], lines: [], sessions: [] }, NOW)
    expect(plan).toMatchObject({ items: [], reviewed: 0 })
    expect(plan.missing.map((item) => item.need)).toEqual(['Review 5 more games', 'Try 25 more puzzles'])
  })

  it('counts only reviewed games whose side is known', () => {
    const data = build(times(3, () => [slip({ offered: 3 })]), (index) => (index === 0 ? { userSide: null } : {}))
    const plan = trainingPlan(data, NOW)
    expect(plan.items).toEqual([])
    expect(plan.reviewed).toBe(2)
    expect(plan.missing[0]).toMatchObject({ need: 'Review 3 more games', have: 2, goal: 5, to: '/import' })
  })
})

describe('kinds of mistakes', () => {
  // Five games. Material: 0.2 in three of them. Allowed mate: 0.5 in three. Per game 0.12 and 0.30.
  const mated = { classification: 'blunder' as const, loss: 0.5, score: { kind: 'mate' as const, moves: 2, winner: 'b' as const } }
  const data = build([
    [slip({ offered: 3 }), fine({ side: 'b', ply: 2 }), slip({ ply: 3, ...mated })],
    [slip({ offered: 3 }), fine({ side: 'b', ply: 2 }), slip({ ply: 3, ...mated })],
    [slip({ offered: 3 }), fine({ side: 'b', ply: 2 }), slip({ ply: 3, ...mated })],
    [fine({ offered: 0 })],
    [fine({ offered: 0 })],
  ])

  it('ranks by the points lost per reviewed game, worked out by hand', () => {
    const [first, second] = trainingPlan(data, NOW).items
    expect(first).toMatchObject({ id: 'kind-allowed-mate', task: { to: '/training?section=mistakes&kind=allowed-mate', detail: '3 positions' }, also: { to: '/puzzles?theme=defensiveMove' } })
    expect(first!.pointsPerGame).toBeCloseTo(0.3)
    expect(first!.why).toContain('about 0.30 points per reviewed game, the most of the findings here')
    expect(first!.why).toContain('estimate')
    expect(first!.evidence).toContain('3 positions in 3 of 5 reviewed games')
    expect(first!.examples).toHaveLength(3)
    expect(first!.examples[0]).toEqual({ label: '1. f3 vs Ben', to: '/training?section=mistakes&kind=allowed-mate&at=g0%3A3' })
    expect(second!.id).toBe('kind-material')
    expect(second!.pointsPerGame).toBeCloseTo(0.12)
    expect(second!.measure).toBe('Per 10 reviewed games, now 6.0.')
  })

  it('gives the same plan whatever the order of the data', () => {
    const turned = { ...data, games: [...data.games].reverse(), reviews: [...data.reviews].reverse() }
    expect(trainingPlan(turned, NOW)).toEqual(trainingPlan(data, NOW))
  })

  it('opens exactly the positions it counts', () => {
    const list = mistakeExercises(data.games, data.reviews, [])
    for (const item of trainingPlan(data, NOW).items.filter((row) => row.id.startsWith('kind-'))) {
      const filter = readFilter(new URLSearchParams(item.task.to.split('?')[1]))
      expect(item.evidence.startsWith(`${list.filter((row) => matchesFilter(row, filter)).length} positions`)).toBe(true)
    }
  })

  it('needs three positions from two games, and some cost', () => {
    const few = build([[slip({ offered: 3 }), slip({ ply: 3, offered: 3 })], ...times(4, () => [fine()])])
    expect(ids(few)).not.toContain('kind-material')
    const oneGame = build([[slip({ offered: 3 }), slip({ ply: 3, offered: 3 }), slip({ ply: 5, offered: 3 })], ...times(4, () => [fine()])])
    expect(ids(oneGame)).not.toContain('kind-material')
  })

  it('leaves out a finding whose positions are nearly all in a stronger one', () => {
    const winning = { kind: 'cp' as const, cp: 600 }
    const both = build(times(5, (index) => [fine({ score: winning }), fine({ side: 'b', ply: 2, score: winning }), slip({ ply: 3, offered: index < 4 ? 3 : 0, loss: 0.4 })]))
    expect(ids(both).filter((id) => id.startsWith('kind-'))).toEqual(['kind-lead'])
  })

  it('says when older analyses cannot show left material', () => {
    const old = build([...times(3, () => [slip({ offered: 3 })]), ...times(3, () => [fine()])])
    expect(trainingPlan(old, NOW).items.find((item) => item.id === 'kind-material')!.evidence).toContain('3 of the 6 do')
  })

  it('suggests puzzles once every position is solved and none is due', () => {
    const solved = { ...data, sessions: ['g0:3', 'g1:3', 'g2:3'].map((id) => session(id, true, NOW - 1000)) }
    expect(trainingPlan(solved, NOW).items[0]!.task).toMatchObject({ to: '/puzzles?theme=defensiveMove' })
    const material = { ...data, sessions: ['g0:1', 'g1:1', 'g2:1'].map((id) => session(id, true, NOW - 1000)) }
    expect(trainingPlan(material, NOW).items.find((item) => item.id === 'kind-material')!.task).toMatchObject({ label: 'Replay the costliest game', to: '/analysis?game=g0' })
  })

  it('compares the latest ten games with those before', () => {
    const many = build(times(20, (index) => [index < 6 ? slip({ offered: 3 }) : fine()]))
    expect(trainingPlan(many, NOW).items[0]!.measure).toBe('Per 10 reviewed games: 0 in the latest 10, 6.0 before.')
    const undated = build(times(20, (index) => [index < 6 ? slip({ offered: 3 }) : fine()]), () => ({ playedAt: 0 }))
    expect(trainingPlan(undated, NOW).items[0]!.measure).toBe('Per 10 reviewed games, now 3.0.')
  })
})

describe('phase and time trouble', () => {
  it('charges a weak phase only with the loss above the rate elsewhere', () => {
    // Per game: 20 opening moves with no loss, 20 endgame moves of which 2 lose 0.2 each.
    const data = build(times(5, () => [...times(20, (index) => fine({ ply: index * 2 + 1 })), ...times(20, (index) => (index < 2 ? slip : fine)({ ply: 61 + index * 2, fenBefore: ENDING }))]))
    const item = trainingPlan(data, NOW).items.find((row) => row.id === 'phase-endgame')!
    // Mean loss 0.02 on 100 moves against 0 elsewhere, over 5 games.
    expect(item.pointsPerGame).toBeCloseTo(0.4)
    expect(item.evidence).toContain('10.0 mistakes, missed chances or blunders per 100 moves there, against 0.0 in the opening. 100 moves in 5 reviewed games.')
    expect(item).toMatchObject({ task: { to: '/training?section=mistakes&phase=endgame' }, also: { to: `/training?section=endgames&id=${ENDGAMES[0]!.id}` } })
    expect(item.why).toContain('more than your rate elsewhere')
  })

  const clock = (seconds: number) => `{ [%clk 0:${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}] }`
  /** Two-player shuffle of knights with White on 100 seconds, then on 5. */
  const timed = (plies: number, lowFrom: number) => {
    const cycle = ['Nf3', 'Nf6', 'Ng1', 'Ng8']
    return times(plies, (index) => `${index % 2 ? '' : `${index / 2 + 1}. `}${cycle[index % 4]} ${clock(index >= lowFrom ? 5 : 100)}`).join(' ')
  }

  it('compares moves made with under a tenth of the time with the others', () => {
    const plies = 40
    const moves = times(plies, (index) => (index % 2 ? fine({ side: 'b', ply: index + 1 }) : (index === 38 ? slip : fine)({ ply: index + 1, fenBefore: FULL })))
    const data = build(times(5, () => moves), () => ({ pgn: timed(plies, 20), plies, timeControl: '100+0' }))
    const item = trainingPlan(data, NOW).items.find((row) => row.id === 'time')!
    // White has 9 own moves from ply 23 on with 5 seconds left, so 45 in all with 5 errors.
    expect(item.evidence).toContain('11.1 mistakes')
    expect(item.evidence).toContain('45 moves in 5 reviewed games with clock times')
    expect(item.evidence).toContain('need not be the cause')
    expect(item.pointsPerGame).toBeCloseTo(0.2)
    expect(item.task.to).toBe('/training?section=mistakes&time=low')
    expect(trainingPlan({ ...data, games: data.games.map((game) => ({ ...game, timeControl: '-' })) }, NOW).items.map((row) => row.id)).not.toContain('time')
  })

  it('reads clocks with and without variations, and survives a broken game', () => {
    const plain = storedGame({ pgn: `[TimeControl "60+0"]\n\n1. e4 ${clock(58)} e5 ${clock(57)} 1-0`, plies: 2 })
    expect(clockTimes(plain)).toEqual([58, 57])
    expect(clockTimes(storedGame({ pgn: `1. e4 ${clock(58)} (1. d4 ${clock(50)}) 1... e5 1-0`, plies: 2 }))).toEqual([58, undefined])
    expect(clockTimes(storedGame({ pgn: `1. e4 ${clock(58)} Kxx ( 1-0`, plies: 2 }))).toEqual([])
    const review = storedReview({ moves: [fine(), fine({ side: 'b', ply: 2 }), fine({ ply: 3 })] })
    const game = storedGame({ pgn: `1. e4 ${clock(58)} e5 ${clock(57)} 2. d4 ${clock(3)} 1-0`, plies: 3, timeControl: '60+0' })
    expect([...timeBefore(game, review)!.before]).toEqual([[1, 60], [3, 58]])
    expect(timeBefore(game, storedReview({ moves: [fine()] }))).toBeNull()
    // Half the time after a berserk, so 6 of 30 seconds is not under a tenth; and "minutes" in the tag fit no clock.
    const berserk = timeBefore({ ...game, pgn: `1. e4 ${clock(30)} e5 ${clock(57)} 2. d4 ${clock(4)} 1-0` }, review)!
    expect(berserk.start).toBe(30)
    expect(timeBefore({ ...game, timeControl: '10+0' }, review)).toBeNull()
  })
})

describe('openings', () => {
  const named = () => ({ opening: { eco: 'C50', name: 'Italian Game: Two Knights' } })
  const worse = (cp: number) => [fine({ ply: 1, san: 'e4', isTheory: true }), slip({ ply: 3, fenBefore: FULL, loss: 0.1, classification: 'inaccuracy', score: { kind: 'cp', cp } })]

  it('finds the opening that leaves the player worse and offers a line to save', () => {
    const data = build([...times(4, () => worse(-200)), [fine()]], (index) => (index < 4 ? named() : {}))
    const item = trainingPlan(data, NOW).items.find((row) => row.id === 'opening-w|Italian Game')!
    expect(item.finding).toBe('The Italian Game (White) leaves you worse')
    expect(item.evidence).toContain('33% on average, over 4 reviewed games')
    expect(item.pointsPerGame).toBeCloseTo(0.08)
    expect(item.task).toMatchObject({ to: '/openings?moves=e4' })
    const line = { ...createLine('w', 'Italian Game', ['e4'], 'C50', NOW), dueAt: NOW + DAY }
    expect(trainingPlan({ ...data, lines: [line] }, NOW).items.find((row) => row.id === item.id)!.task.to).toBe('/training?section=openings')
  })

  it('stays silent with three games or a small disadvantage', () => {
    expect(ids(build([...times(3, () => worse(-200)), [fine()], [fine()]], (index) => (index < 3 ? named() : {})))).toEqual([])
    expect(ids(build(times(5, () => worse(-40)), named))).toEqual([])
  })
})

describe('findings without a cost in points', () => {
  it('come after the measured ones, due lines first', () => {
    const data = build(times(5, () => [slip({ offered: 3 }), ...times(3, (index) => fine({ ply: 61 + index * 2, fenBefore: ENDING }))]))
    const failing = times(8, () => attempt({ themes: ['fork'], solved: false }))
    const solving = times(17, () => attempt({ themes: ['pin'] }))
    const plan = trainingPlan({ ...data, attempts: [...failing, ...solving], lines: [createLine('w', 'London System', ['d4'], undefined, NOW - DAY)] }, NOW)
    expect(plan.items.map((item) => item.id)).toEqual(['kind-material', 'lines', 'theme-fork', 'endgames'])
    expect(plan.items[1]).toMatchObject({ finding: '1 opening line due', pointsPerGame: null })
    expect(plan.items[1]!.why).toContain('does not show what it costs')
    expect(plan.items[2]).toMatchObject({ evidence: '0 of 8 solved on the first try without a hint (0%), against 68% over all 25 puzzles.', task: { to: '/puzzles?theme=fork' } })
    expect(plan.items[3]!.evidence).toBe('5 of your 5 reviewed games reached an endgame.')
    expect(plan.missing.map((item) => item.id)).toEqual(['clocks'])
  })

  it('never holds more than the limit', () => {
    const lots = build(times(6, (index) => [slip({ offered: 3, missedMateIn: null }), slip({ ply: 3, loss: 0.3, missedOpportunity: true }), slip({ ply: 5, loss: 0.3, missedMateIn: 2 }), slip({ ply: 7, loss: 0.5, score: { kind: 'mate', moves: 1, winner: 'b' } }), fine({ ply: 61 + index, fenBefore: ENDING })]))
    const plan = trainingPlan({ ...lots, lines: [createLine('w', 'A', ['e4'], undefined, 0)], attempts: times(25, (index) => attempt({ themes: ['fork'], solved: index > 12 })) }, NOW)
    expect(plan.items.length).toBeLessThanOrEqual(RECOMMEND.limit)
  })
})

describe('mistake review', () => {
  it('keeps one set of positions when a game was reviewed twice', () => {
    const game = storedGame()
    const reviews = [storedReview({ id: 'a', depth: 10, moves: [slip()] }), storedReview({ id: 'b', depth: 16, moves: [slip()] })]
    expect(mistakeExercises([game], reviews, [])).toHaveLength(1)
  })

  it('writes and reads its address, ignoring unknown values', () => {
    const filter = { kind: 'material', phase: 'endgame', opening: "b|Queen's Gambit Declined", shortOfTime: true } as const
    expect(readFilter(new URLSearchParams(mistakesLink(filter).split('?')[1]))).toEqual(filter)
    expect(readFilter(new URLSearchParams('kind=nonsense&phase=lunch&time=high'))).toEqual(NO_FILTER)
  })

  it('spaces out solved positions and brings failed ones straight back', () => {
    const at = (list: TrainingSession[]) => mistakeRecall(list).get('x')
    expect(at([session('x', true, 0)])).toEqual({ box: 1, dueAt: DAY })
    // The second right answer came early, so nothing moves.
    expect(at([session('x', true, 0), session('x', true, 1000)])).toEqual({ box: 1, dueAt: DAY })
    expect(at([session('x', true, DAY), session('x', true, 0)])).toEqual({ box: 2, dueAt: DAY + 3 * DAY })
    expect(at([session('x', true, 0), session('x', false, 1000)])).toEqual({ box: 0, dueAt: 1000 })
    expect(at([session('x', true, 0, 'endgame')])).toBeUndefined()
  })

  it('puts due positions before new ones and holds the rest back', () => {
    const { games, reviews } = build(times(3, () => [slip()]))
    const list = mistakeExercises(games, reviews, [])
    const queue = mistakeQueue(list, [session('g0:1', false, NOW - DAY), session('g1:1', true, NOW - 1000)], NOW)
    expect(queue.due.map((item) => item.id)).toEqual(['g0:1'])
    expect(queue.fresh.map((item) => item.id)).toEqual(['g2:1'])
    expect(queue.later.map((item) => item.id)).toEqual(['g1:1'])
    expect(queue.nextAt).toBe(NOW - 1000 + DAY)
  })
})
