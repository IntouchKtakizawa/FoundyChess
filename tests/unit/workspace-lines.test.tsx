import { act, fireEvent, render, renderHook, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { EngineLines } from '@/components/analysis/EngineLines'
import { GameTrace } from '@/components/analysis/GameTrace'
import { addLine, branchPoint, formatSpent, lineSteps, moveTimes, removeAt } from '@/components/analysis/lines'
import { keyMoments, stepMoment } from '@/components/analysis/moments'
import { MoveSheet } from '@/components/analysis/MoveSheet'
import { canRetry, judgeAttempt, type Trial } from '@/components/analysis/retry'
import { Moments } from '@/components/analysis/ReviewSummary'
import { phaseStarts, traceRuns } from '@/components/analysis/trace'
import { BrilliantBurst } from '@/components/board/MoveEffects'
import { AccountProvider } from '@/contexts/AccountContext'
import { SettingsProvider } from '@/contexts/SettingsContext'
import { parsePgn } from '@/features/chess/pgn'
import { START_FEN } from '@/features/chess/position'
import { createTree, isMainline, mainline, ROOT } from '@/features/chess/tree'
import { useGameTree } from '@/hooks/useGameTree'
import type { EngineLine, Score } from '@/types'
import { freshStore, reviewedMove, storedReview } from '../helpers'

const cp = (value: number): Score => ({ kind: 'cp', cp: value })
const wrap = (node: React.ReactNode) => (
  <AccountProvider loader={null} guest={freshStore()}>
    <SettingsProvider>{node}</SettingsProvider>
  </AccountProvider>
)
const engineLine = (rank: number, ...pv: string[]): EngineLine => ({ rank, depth: 12, score: cp(30), pv })

beforeEach(() => localStorage.clear())

describe('engine line steps', () => {
  it('gives the position after every move and numbers them', () => {
    const steps = lineSteps(START_FEN, ['e2e4', 'e7e5', 'g1f3'])
    expect(steps.map((step) => `${step.prefix}${step.san}`)).toEqual(['1.e4', 'e5', '2.Nf3'])
    expect(steps[2]!.fen).toMatch(/^rnbqkbnr\/pppp1ppp\/8\/4p3\/4P3\/5N2\//)
    expect(lineSteps(steps[0]!.fen, ['c7c5', 'g1f3']).map((step) => step.prefix)).toEqual(['1…', '2.'])
  })

  it('stops at a move that is not legal and at the limit', () => {
    expect(lineSteps(START_FEN, ['e2e4', 'e2e4', 'g1f3'])).toHaveLength(1)
    expect(lineSteps(START_FEN, ['e2e4', 'e7e5', 'g1f3'], 2)).toHaveLength(2)
    expect(lineSteps(START_FEN, [])).toEqual([])
  })
})

describe('lines in the tree', () => {
  it('adds a line as a variation, follows moves that exist, and undoes it in one step', () => {
    const { result } = renderHook(() => useGameTree(parsePgn('1. e4 e5 2. Nf3 Nc6')))
    act(() => result.current.playLine(['e4', 'c5', 'Nf3']))
    const { tree, current } = result.current
    expect(result.current.node.san).toBe('Nf3')
    expect(isMainline(tree, current)).toBe(false)
    expect(mainline(tree).map((node) => node.san)).toEqual(['', 'e4', 'e5', 'Nf3', 'Nc6'])
    expect(branchPoint(tree, current)).toBe(mainline(tree)[1]!.id)
    act(() => result.current.undo())
    expect(Object.keys(result.current.tree.nodes)).toHaveLength(5)
  })

  it('can stay at the first move of a line and start from another position', () => {
    const { result } = renderHook(() => useGameTree(parsePgn('1. e4 e5 2. Nf3 Nc6')))
    act(() => result.current.toEnd())
    act(() => result.current.playLine(['d4', 'd5'], { from: ROOT, land: 1 }))
    expect(result.current.node.san).toBe('d4')
    expect(result.current.node.children).toHaveLength(1)
    const before = result.current.tree
    act(() => result.current.playLine(['Ke4']))
    expect(result.current.tree).toBe(before)
  })

  it('only moves the board when the deleted move is part of what it shows', () => {
    const base = addLine(createTree(), ROOT, ['e4', 'e5'])
    const { tree, ids } = addLine(base.tree, base.ids[0]!, ['c5', 'Nf3'])
    expect(removeAt(tree, base.ids[1]!, ids[0]!)?.current).toBe(base.ids[1])
    expect(removeAt(tree, ids[1]!, ids[0]!)?.current).toBe(base.ids[0])
    expect(removeAt(tree, ROOT, ROOT)).toBeNull()
  })
})

describe('time spent on a move', () => {
  const game = (clocks: string[], tags = '') => mainline(parsePgn(`${tags}1. e4 {[%clk ${clocks[0]}]} e5 {[%clk ${clocks[1]}]} 2. Nf3 {[%clk ${clocks[2]}]} Nc6 {[%clk ${clocks[3]}]} *`))
  const spent = (line: ReturnType<typeof game>, control?: string) => line.slice(1).map((node) => moveTimes(line, control).get(node.id))

  it('is the drop of the own clock', () => {
    expect(spent(game(['0:04:58', '0:04:57', '0:04:40', '0:04:57']), '300+0')).toEqual([2, 3, 18, 0])
  })

  it('adds the increment and leaves out the first moves, whose increment differs by site', () => {
    expect(spent(game(['0:03:00', '0:03:00', '0:02:55', '0:03:01']), '180+2')).toEqual([undefined, undefined, 7, 1])
  })

  it('is unknown without a plain time control, without clocks or when time was added', () => {
    const line = game(['0:04:58', '0:04:57', '0:09:00', '0:04:57'])
    expect(spent(line, '300')[2]).toBeUndefined()
    expect(moveTimes(line, '40/7200:3600').size).toBe(0)
    expect(moveTimes(line, undefined).size).toBe(0)
    expect(moveTimes(mainline(parsePgn('1. e4 e5')), '300+0').size).toBe(0)
  })

  it('is short', () => {
    expect([0, 4, 0.6, 59.6, 72, 600].map(formatSpent)).toEqual(['0s', '4s', '0.6s', '1:00', '1:12', '10:00'])
  })
})

describe('the evaluation graph', () => {
  it('leaves a gap where nothing was evaluated', () => {
    expect(traceRuns([cp(0), cp(10), null, cp(5), undefined])).toEqual([{ from: 0, to: 1 }, { from: 3, to: 3 }])
    expect(traceRuns([])).toEqual([])
  })

  it('finds where the phases begin, also in a game from a later position', () => {
    const full = 'r1bq1rk1/pppp1ppp/2n2n2/2b1p3/2B1P3/2NP1N2/PPP2PPP/R1BQ1RK1'
    const ending = '4k3/pppp4/8/8/8/8/PPPP4/4K3'
    expect(phaseStarts([{ fenBefore: `${full} b - - 0 12` }, { fenBefore: `${full} w - - 0 13` }, { fenBefore: `${ending} b - - 0 40` }])).toEqual([
      { phase: 'opening', index: 0 },
      { phase: 'middlegame', index: 1 },
      { phase: 'endgame', index: 2 },
    ])
  })

  it('marks the moves that mattered, reads them out, and moves with the keyboard', () => {
    const onSelect = vi.fn()
    const review = storedReview({
      moves: [reviewedMove({ ply: 1, classification: 'best', loss: 0 }), reviewedMove({ ply: 2, side: 'b', san: 'g5', classification: 'blunder' }), reviewedMove({ ply: 3, classification: 'inaccuracy' })],
    })
    const { container, rerender } = render(<GameTrace review={review} ply={2} onSelect={onSelect} times={[undefined, 12, 3]} />)
    expect([...container.querySelectorAll('[data-mark]')].map((mark) => mark.getAttribute('data-mark'))).toEqual(['blunder', 'inaccuracy'])
    const slider = screen.getByRole('slider')
    expect(slider).toHaveAttribute('aria-valuetext', '1… g5, -0.6, Blunder, 12s spent')
    fireEvent.keyDown(slider, { key: 'ArrowRight' })
    fireEvent.keyDown(slider, { key: 'Home' })
    fireEvent.keyDown(slider, { key: 'PageUp' })
    expect(onSelect.mock.calls.flat()).toEqual([3, 0, 3])
    expect(screen.getByTestId('time-bars').querySelectorAll('[style*="height"]')).toHaveLength(2)
    rerender(<GameTrace review={review} ply={2} onSelect={onSelect} times={[undefined, undefined, undefined]} />)
    expect(screen.queryByTestId('time-bars')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Time per move' })).toBeNull()
  })
})

describe('key moments', () => {
  const review = storedReview({
    critical: [1, 4],
    moves: [
      reviewedMove({ ply: 1, classification: 'inaccuracy' }),
      reviewedMove({ ply: 2, side: 'b', classification: 'blunder' }),
      reviewedMove({ ply: 3, classification: 'best' }),
      reviewedMove({ ply: 4, side: 'b', classification: 'great' }),
      reviewedMove({ ply: 5, classification: 'mistake' }),
    ],
  })

  it('are the critical moves with every mistake, blunder, brilliant and great move', () => {
    expect(keyMoments(review).map((move) => move.ply)).toEqual([1, 2, 4, 5])
    expect(keyMoments(review, { side: 'w', kind: null }).map((move) => move.ply)).toEqual([1, 5])
    expect(keyMoments(review, { side: 'b', kind: 'blunder' }).map((move) => move.ply)).toEqual([2])
  })

  it('are walked in order and end at both sides', () => {
    const moments = keyMoments(review)
    expect([stepMoment(moments, 0, 1), stepMoment(moments, 2, 1), stepMoment(moments, 3, -1), stepMoment(moments, 5, 1), stepMoment(moments, 1, -1)]).toEqual([1, 4, 2, null, null])
  })

  it('filter the list by side and class', () => {
    const onFilter = vi.fn()
    const { rerender } = render(<Moments review={review} onSelect={() => {}} currentPly={0} filter={{ side: null, kind: null }} onFilter={onFilter} />)
    expect(screen.getAllByRole('listitem')).toHaveLength(2)
    fireEvent.click(screen.getByRole('radio', { name: 'Black' }))
    expect(onFilter).toHaveBeenLastCalledWith({ side: 'b', kind: null })
    fireEvent.change(screen.getByRole('combobox', { name: 'Class' }), { target: { value: 'blunder' } })
    expect(onFilter).toHaveBeenLastCalledWith({ side: null, kind: 'blunder' })
    rerender(<Moments review={review} onSelect={() => {}} currentPly={0} filter={{ side: 'b', kind: 'mistake' }} onFilter={onFilter} />)
    expect(screen.queryByRole('listitem')).toBeNull()
    expect(screen.getByText('Nothing in this list matches the filter.')).toBeTruthy()
  })
})

describe('try it yourself', () => {
  const move = reviewedMove({ classification: 'mistake' })
  const trial = (uci: string, san = uci): Trial => ({ move, before: 0, attempt: { id: 9, uci, san, created: true } })

  it('is offered for errors with a better move only', () => {
    expect(canRetry(move)).toBe(true)
    expect(canRetry(reviewedMove({ classification: 'good' }))).toBe(false)
    expect(canRetry(reviewedMove({ bestUci: null }))).toBe(false)
  })

  it('knows the best move and the game move without the engine', () => {
    expect(judgeAttempt({ ...trial('e2e4'), attempt: null }, null, 'off')).toBeNull()
    expect(judgeAttempt(trial('e2e4'), null, 'off')).toEqual({ state: 'best' })
    expect(judgeAttempt(trial('f2f3'), null, 'off')).toEqual({ state: 'same' })
    expect(judgeAttempt(trial('d1h5', 'Qh5#'), null, 'off')).toEqual({ state: 'sound', loss: 0, kind: 'best' })
  })

  it('never calls an unjudged move wrong', () => {
    expect(judgeAttempt(trial('d2d4'), null, 'off')).toEqual({ state: 'unknown', reason: 'off' })
    expect(judgeAttempt(trial('d2d4'), null, 'searching')).toEqual({ state: 'checking' })
    expect(judgeAttempt(trial('d2d4'), null, 'complete')).toEqual({ state: 'unknown', reason: 'stopped' })
    expect(judgeAttempt(trial('d2d4'), null, 'error')).toEqual({ state: 'unknown', reason: 'stopped' })
  })

  it('takes the verdict of the live engine only when it is about this move', () => {
    const live = reviewedMove({ uci: 'd2d4', classification: 'excellent', loss: 0.01 })
    expect(judgeAttempt(trial('d2d4'), live, 'refining')).toEqual({ state: 'sound', loss: 0.01, kind: 'excellent' })
    expect(judgeAttempt(trial('d2d4'), { ...live, classification: 'blunder', loss: 0.4 }, 'complete')).toEqual({ state: 'poor', loss: 0.4, kind: 'blunder' })
    expect(judgeAttempt(trial('c2c4'), live, 'refining')).toEqual({ state: 'checking' })
    expect(judgeAttempt(trial('d2d4'), { ...live, fenBefore: 'other' }, 'refining')).toEqual({ state: 'checking' })
  })
})

describe('engine lines on screen', () => {
  const props = { fen: START_FEN, count: 1, running: true, orientation: 'w' as const, onCopy: () => {} }

  it('plays up to the chosen move', () => {
    const onPlay = vi.fn()
    render(wrap(<EngineLines {...props} lines={[engineLine(1, 'e2e4', 'e7e5', 'g1f3')]} onPlay={onPlay} />))
    fireEvent.click(screen.getByRole('button', { name: 'e5' }))
    expect(onPlay).toHaveBeenCalledWith(['e2e4', 'e7e5'])
  })

  it('holds still while a mouse is over it, and shows the position', () => {
    const { rerender } = render(wrap(<EngineLines {...props} lines={[engineLine(1, 'e2e4')]} onPlay={() => {}} />))
    const move = screen.getByRole('button', { name: '1. e4'.replace(' ', '') })
    fireEvent.pointerMove(move, { pointerType: 'mouse' })
    fireEvent.pointerEnter(move, { pointerType: 'mouse' })
    expect(screen.getByTestId('line-preview')).toBeTruthy()
    rerender(wrap(<EngineLines {...props} lines={[engineLine(1, 'd2d4')]} onPlay={() => {}} />))
    expect(screen.queryByRole('button', { name: /d4/ })).toBeNull()
    fireEvent.pointerLeave(screen.getByTestId('engine-lines').parentElement!)
    expect(screen.getByRole('button', { name: /d4/ })).toBeTruthy()
    expect(screen.queryByTestId('line-preview')).toBeNull()
  })
})

describe('move sheet', () => {
  it('offers to promote or delete the variation on the board, and nothing on the main line', () => {
    const base = addLine(createTree(), ROOT, ['e4', 'e5'])
    const { tree, ids } = addLine(base.tree, base.ids[0]!, ['c5'])
    const onPromote = vi.fn()
    const props = { tree, onSelect: () => {}, onPromote, onRemove: () => {} }
    const { rerender } = render(<MoveSheet {...props} current={base.ids[1]!} />)
    expect(screen.queryByRole('button', { name: 'Make main line' })).toBeNull()
    rerender(<MoveSheet {...props} current={ids[0]!} />)
    fireEvent.click(screen.getByRole('button', { name: 'Make main line' }))
    expect(onPromote).toHaveBeenCalledWith(ids[0])
  })

  it('shows evaluation and time without changing the name of the move', () => {
    const { tree, ids } = addLine(createTree(), ROOT, ['e4'])
    render(<MoveSheet tree={tree} current={ROOT} onSelect={() => {}} classes={new Map([[ids[0]!, 'book']])} scores={new Map([[ids[0]!, cp(25)]])} times={new Map([[ids[0]!, 4]])} />)
    const button = screen.getByRole('button', { name: 'e4, Book' })
    expect(button).toHaveTextContent(/^e4$/)
    expect(button.parentElement).toHaveTextContent('e44s+0.3')
    expect(button.title).toContain('Evaluation +0.3. 4s spent.')
  })
})

describe('the brilliant celebration', () => {
  it('is one Doge, one ring and a few sparks, and goes below a move on the top row', () => {
    const { container } = render(<BrilliantBurst style={{ left: '50%', top: '0%' }} delay={0} />)
    expect(container.querySelectorAll('.fx')).toHaveLength(8)
    const doge = container.querySelectorAll<HTMLElement>('.fx-doge')
    expect(doge).toHaveLength(1)
    expect(doge[0]!.style.getPropertyValue('--dy')).toBe('84%')
  })
})
