import type { MoveClass, ReviewedMove } from '@/types'
import { CLASS_INFO, isError } from './method'

/**
 * How a reviewed move is presented. "book" and "missed" are not new review classes:
 * they relabel flags the review already stored, so no result changes.
 */
export type DisplayKind = MoveClass | 'book' | 'missed'

export function displayKind(move: Pick<ReviewedMove, 'classification' | 'isTheory' | 'missedOpportunity'>): DisplayKind {
  const kind = move.classification
  if (kind === 'brilliant' || kind === 'great') return kind
  if (move.isTheory && !isError(kind)) return 'book'
  // A missed blunder stays a blunder: hiding it behind a softer label would mislead.
  if (move.missedOpportunity && (kind === 'inaccuracy' || kind === 'mistake')) return 'missed'
  return kind
}

const describe = (kind: MoveClass, color = `var(--c-${kind})`) => ({ label: CLASS_INFO[kind].label, meaning: CLASS_INFO[kind].meaning, color })

export const DISPLAY_INFO: Record<DisplayKind, { label: string; meaning: string; color: string }> = {
  brilliant: describe('brilliant'),
  great: describe('great'),
  best: describe('best'),
  excellent: describe('excellent'),
  good: describe('good'),
  book: { label: 'Book', meaning: 'A known opening move.', color: 'var(--c-book)' },
  inaccuracy: describe('inaccuracy'),
  mistake: describe('mistake'),
  blunder: describe('blunder'),
  missed: { label: 'Missed Opportunity', meaning: 'The opponent slipped and this move did not take advantage.', color: 'var(--c-missed)' },
}

export const DISPLAY_ORDER = Object.keys(DISPLAY_INFO) as DisplayKind[]
