import { playMove, START_FEN } from '@/features/chess/position'
import type { RepertoireLine, Side } from '@/types'
import { newId } from '@/utils'

const DAY = 86_400_000
/** Days until the next drill for each box. A mistake sends the line back to the first one. */
export const BOX_DAYS = [0, 1, 3, 7, 16, 35] as const

export function createLine(side: Side, name: string, moves: string[], eco?: string, now = Date.now()): RepertoireLine {
  return { id: newId('line'), updatedAt: now, side, name, moves, box: 0, dueAt: now, ...(eco ? { eco } : {}) }
}

export function scheduleLine(line: RepertoireLine, success: boolean, now = Date.now()): RepertoireLine {
  const box = success ? Math.min(line.box + 1, BOX_DAYS.length - 1) : 0
  return { ...line, box, lastDrilledAt: now, updatedAt: now, dueAt: now + BOX_DAYS[box]! * DAY }
}

export const isDue = (line: RepertoireLine, now = Date.now()) => line.dueAt <= now

/** Moves the player makes in a line, as indexes into `moves`. */
export function ownMoves(line: Pick<RepertoireLine, 'side' | 'moves'>): number[] {
  return line.moves.map((_, index) => index).filter((index) => (index % 2 === 0) === (line.side === 'w'))
}

export function linePositions(moves: readonly string[]): string[] {
  const fens = [START_FEN]
  for (const san of moves) {
    const made = playMove(fens.at(-1)!, san)
    if (!made) break
    fens.push(made.fen)
  }
  return fens
}

export const sameLine = (a: Pick<RepertoireLine, 'side' | 'moves'>, b: Pick<RepertoireLine, 'side' | 'moves'>) =>
  a.side === b.side && a.moves.join(' ') === b.moves.join(' ')
