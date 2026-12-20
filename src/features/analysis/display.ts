import type { MoveClass, ReviewedMove } from '@/types'
import { CLASS_INFO, CLASS_ORDER, isError } from './method'

export type DisplayKind = MoveClass

/**
 * The class shown for a reviewed move. Reviews of method 1 stored theory and missed chances
 * as flags next to the class. Since method 2 they are classes, and this returns them unchanged.
 */
export function displayKind(move: Pick<ReviewedMove, 'classification' | 'isTheory' | 'missedOpportunity'>): DisplayKind {
  const kind = move.classification
  if (kind === 'brilliant' || kind === 'great') return kind
  if (move.isTheory && !isError(kind)) return 'book'
  // A missed blunder stays a blunder: hiding it behind a softer label would mislead.
  if (move.missedOpportunity && (kind === 'inaccuracy' || kind === 'mistake')) return 'missed'
  return kind
}

export const DISPLAY_INFO = CLASS_INFO
export const DISPLAY_ORDER = CLASS_ORDER
