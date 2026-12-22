import type { Side } from '@/types'
import { materialBalance, sideToMove } from './position'

export type CapturedType = 'p' | 'n' | 'b' | 'r' | 'q'

const TYPES: readonly CapturedType[] = ['p', 'n', 'b', 'r', 'q']

function count(fen: string, piece: string): number {
  return fen.split(' ')[0]!.split(piece).length - 1
}

/**
 * The pieces each side has taken on the way to the last position, pawns first. Read from the
 * moves played and not from what is missing on the board, so that a set-up position does not
 * show captures that never happened and a promotion is not mistaken for one.
 */
export function capturedPieces(fens: readonly string[]): Record<Side, CapturedType[]> {
  const taken: Record<Side, CapturedType[]> = { w: [], b: [] }
  for (let i = 1; i < fens.length; i += 1) {
    const mover = sideToMove(fens[i - 1]!)
    for (const type of TYPES) {
      const piece = mover === 'w' ? type : type.toUpperCase()
      if (count(fens[i]!, piece) < count(fens[i - 1]!, piece)) taken[mover].push(type)
    }
  }
  for (const list of Object.values(taken)) list.sort((a, b) => TYPES.indexOf(a) - TYPES.indexOf(b))
  return taken
}

/** Pawns of material `side` is ahead by on the board, or 0 when it is not ahead. */
export function materialLead(fen: string, side: Side): number {
  const balance = materialBalance(fen)
  return Math.max(0, side === 'w' ? balance : -balance)
}
