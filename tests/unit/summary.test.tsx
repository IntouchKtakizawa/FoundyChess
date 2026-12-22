import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { Moments, PhaseTable, Recommendations } from '@/components/analysis/ReviewSummary'
import { BoardControls } from '@/components/board/BoardControls'
import { PlayerStrip } from '@/components/board/PlayerStrip'
import { advice, consistency, largestSwings, missedChances, openingSummary, phaseAccuracy, strongestMoves } from '@/features/analysis/summary'
import { capturedPieces, materialLead } from '@/features/chess/material'
import { playMove, START_FEN } from '@/features/chess/position'
import type { ReviewedMove, Score } from '@/types'
import { reviewedMove, storedReview } from '../helpers'

const cp = (value: number): Score => ({ kind: 'cp', cp: value })
/** Only kings and pawns, so every move from it is an endgame move. */
const ENDGAME = '4k3/pppp4/8/8/8/8/PPPP4/4K3 w - - 0 40'

function moves(count: number, change: (index: number) => Partial<ReviewedMove> = () => ({})): ReviewedMove[] {
  return Array.from({ length: count }, (_, index) =>
    reviewedMove({ ply: index + 1, side: index % 2 ? 'b' : 'w', classification: 'good', loss: 0.03, accuracy: 90, score: cp(0), ...change(index) }),
  )
}

function fens(start: string, played: string[]): string[] {
  return played.reduce((list, move) => [...list, playMove(list.at(-1)!, move)!.fen], [start])
}

describe('captured material', () => {
  it('counts what was taken on the way, including en passant', () => {
    expect(capturedPieces(fens(START_FEN, ['e4', 'd5', 'exd5', 'Qxd5']))).toEqual({ w: ['p'], b: ['p'] })
    expect(capturedPieces(fens('4k3/3p4/8/4P3/8/8/8/4K3 b - - 0 1', ['d5', 'exd6']))).toEqual({ w: ['p'], b: [] })
  })

  it('shows no captures for a set-up position or a promotion', () => {
    expect(capturedPieces(['4k3/8/8/8/8/8/8/4K2R w - - 0 1'])).toEqual({ w: [], b: [] })
    expect(capturedPieces(fens('8/P6k/8/8/8/8/7K/8 w - - 0 1', ['a8=Q']))).toEqual({ w: [], b: [] })
    // Capturing while promoting takes the piece, not the pawn that changed.
    expect(capturedPieces(fens('1r5k/P7/8/8/8/8/7K/8 w - - 0 1', ['axb8=Q']))).toEqual({ w: ['r'], b: [] })
  })

  it('gives the lead to one side only', () => {
    const fen = '4k3/8/8/8/8/8/8/R3K3 w - - 0 1'
    expect([materialLead(fen, 'w'), materialLead(fen, 'b')]).toEqual([5, 0])
  })

  it('names the captures and the lead for screen readers', () => {
    render(<PlayerStrip name="Anna" side="w" captured={['p', 'p', 'n']} advantage={5} />)
    expect(screen.getByTestId('material').textContent).toContain('Captured: 2 pawns, 1 knight. Ahead by 5 in material.')
  })
})

describe('game report', () => {
  it('is unavailable when a side has too few moves to measure', () => {
    const review = storedReview({ moves: moves(1) })
    expect(phaseAccuracy(review, 'w')).toEqual({ opening: null, middlegame: null, endgame: null })
    expect(consistency(review, 'w')).toBeNull()
    render(<PhaseTable review={review} />)
    const table = screen.getByTestId('phase-table')
    expect(within(table).getAllByText('not available')).toHaveLength(8)
    expect(table.textContent).not.toMatch(/\d/)
  })

  it('ignores forced moves', () => {
    const review = storedReview({ moves: moves(20, () => ({ weight: 0 })) })
    expect(phaseAccuracy(review, 'w').opening).toBeNull()
    expect(consistency(review, 'w')).toBeNull()
  })

  it('splits accuracy by phase', () => {
    const review = storedReview({
      moves: moves(12, (index) => (index < 6 ? { accuracy: 90 } : { accuracy: 60, fenBefore: ENDGAME })),
    })
    expect(phaseAccuracy(review, 'w')).toEqual({ opening: 90, middlegame: null, endgame: 60 })
  })

  it('scores how even the play was, not how good', () => {
    expect(consistency(storedReview({ moves: moves(16, () => ({ accuracy: 40 })) }), 'w')).toBe(100)
    expect(consistency(storedReview({ moves: moves(32, (index) => ({ accuracy: index % 4 < 2 ? 100 : 40 })) }), 'w')).toBe(70)
  })

  it('finds swings from the start score onwards, without the fields method 1 lacks', () => {
    const review = storedReview({ startScore: cp(0), moves: moves(3, (index) => ({ score: [cp(-300), cp(-290), cp(0)][index]! })) })
    const swings = largestSwings(review)
    expect(swings.map((swing) => swing.move.ply)).toEqual([1, 3])
    expect(swings[0]!.before).toEqual(cp(0))
    expect(swings[0]!.change).toBeLessThan(0)
    expect(swings[1]!.change).toBeGreaterThan(0)
  })

  it('does not count a long mate skipped by a sound move', () => {
    const review = storedReview({ moves: [reviewedMove({ classification: 'best', loss: 0, missedMateIn: 12 })] })
    expect(missedChances(review)).toEqual([])
    expect(advice(review, 'w')).toEqual([])
    const short = storedReview({ moves: [reviewedMove({ classification: 'excellent', loss: 0.01, missedMateIn: 3 })] })
    expect(missedChances(short)).toHaveLength(1)
    expect(advice(short, 'w')[0]!.id).toBe('mate')
  })

  it('keeps the costliest missed chances, in game order', () => {
    const review = storedReview({ moves: moves(12, (index) => ({ classification: 'missed', missedOpportunity: true, loss: index < 4 ? 0.1 : 0.3 })) })
    expect(missedChances(review).map((move) => move.ply)).toEqual([5, 6, 7, 8, 9, 10, 11, 12])
  })

  it('leaves recaptures and obvious best moves out of the strongest', () => {
    const review = storedReview({
      moves: [
        reviewedMove({ ply: 1, san: 'Bxf3', uci: 'g4f3', classification: 'good' }),
        reviewedMove({ ply: 2, san: 'Qxf3', uci: 'd1f3', classification: 'best', gap: 0.07 }),
        reviewedMove({ ply: 3, classification: 'best', gap: 0.3 }),
      ],
    })
    expect(strongestMoves(review)).toEqual([])
  })

  it('lists missed chances and strong moves, and leaves ordinary ones out', () => {
    const review = storedReview({
      moves: [
        ...moves(1, () => ({ classification: 'best', gap: 0 })),
        reviewedMove({ ply: 2, classification: 'mistake', missedOpportunity: true }),
        reviewedMove({ ply: 3, classification: 'great', gap: 0.2 }),
        reviewedMove({ ply: 4, classification: 'best', gap: 0.07 }),
        reviewedMove({ ply: 5, classification: 'brilliant', gap: 0.1 }),
        reviewedMove({ ply: 6, classification: 'best', gap: 0.07, forced: true }),
      ],
    })
    expect(missedChances(review).map((move) => move.ply)).toEqual([2])
    expect(strongestMoves(review).map((move) => move.ply)).toEqual([5, 3, 4])
  })

  it('says where theory ended', () => {
    const review = storedReview({ moves: moves(4, (index) => ({ isTheory: index < 2, score: cp(index * 10) })) })
    const summary = openingSummary(review)
    expect(summary.theoryPlies).toBe(2)
    expect(summary.leftBook?.ply).toBe(3)
    expect(summary.last?.ply).toBe(4)
    expect(openingSummary(storedReview({ moves: moves(2) })).leftBook).toBeNull()
  })

  it('advises only on what the game shows', () => {
    expect(advice(storedReview({ moves: moves(6) }), 'w')).toEqual([])
    const review = storedReview({
      moves: [
        reviewedMove({ ply: 1, classification: 'blunder', loss: 0.4, offered: 3, missedMateIn: 2 }),
        reviewedMove({ ply: 2, side: 'b', classification: 'blunder', loss: 0.5, score: { kind: 'mate', moves: 1, winner: 'w' } }),
      ],
    })
    expect(advice(review, 'w').map((item) => item.id)).toEqual(['mate', 'material'])
    expect(advice(review, 'b').map((item) => item.id)).toEqual(['king'])
    expect(advice(storedReview({ moves: moves(1, () => ({ classification: 'mistake' })) }), 'w')[0]).toMatchObject({ id: 'replay', ply: 1 })
  })

  it('shows one list of moments at a time', async () => {
    const onSelect = vi.fn()
    const review = storedReview({ startScore: cp(0), critical: [1], moves: moves(2, () => ({ classification: 'mistake', score: cp(-300) })) })
    render(<Moments review={review} onSelect={onSelect} currentPly={0} />)
    expect(screen.getAllByRole('listitem')).toHaveLength(1)
    await userEvent.click(screen.getByRole('radio', { name: 'Missed' }))
    expect(screen.queryByRole('listitem')).toBeNull()
    expect(screen.getByText('No clear chance was let go.')).toBeTruthy()
    await userEvent.click(screen.getByRole('radio', { name: 'Swings' }))
    await userEvent.click(screen.getByRole('button', { name: /f3/ }))
    expect(onSelect).toHaveBeenCalledWith(1)
  })

  it('addresses only the side the user played', () => {
    render(<Recommendations review={storedReview({ moves: moves(2, () => ({ classification: 'good' })) })} userSide="w" onSelect={() => {}} />)
    expect(screen.queryByText('Black')).toBeNull()
    expect(screen.getByText('No move in this game points to a particular weakness.')).toBeTruthy()
  })
})

describe('board controls', () => {
  it('sits in the dock that stacks on narrow screens', () => {
    const game = { node: { parent: null, children: [] }, canUndo: false, canRedo: false } as unknown as Parameters<typeof BoardControls>[0]['game']
    const { container } = render(<BoardControls game={game} onFlip={() => {}} />)
    expect(container.firstElementChild!.className).toContain('board-dock')
  })
})

describe('a review that starts from a set-up position', () => {
  it('counts the opening from the real move number', () => {
    const late = 'r1bq1rk1/pppp1ppp/2n2n2/2b1p3/2B1P3/2NP1N2/PPP2PPP/R1BQ1RK1 w - - 0 30'
    const review = storedReview({ moves: moves(8, () => ({ fenBefore: late })) })
    expect(phaseAccuracy(review, 'w').opening).toBeNull()
    expect(phaseAccuracy(review, 'w').middlegame).not.toBeNull()
    expect(openingSummary(review).last).toBeNull()
  })
})
