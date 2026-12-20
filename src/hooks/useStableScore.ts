import { useState } from 'react'
import type { LiveAnalysis } from '@/hooks/useEngine'
import type { Score } from '@/types'

/** Shallower live results swing too much to animate. */
const STABLE_DEPTH = 8

/**
 * The evaluation worth drawing: a live one that changes once per completed depth,
 * otherwise the stored or final one. `held` is the last value drawn.
 */
export function useStableScore(fen: string, live: LiveAnalysis | null, fallback: Score | null) {
  const [settled, setSettled] = useState<{ fen: string; depth: number; score: Score } | null>(null)
  const [held, setHeld] = useState<Score | null>(null)
  const top = live?.lines[0]
  if (top && (top.depth >= STABLE_DEPTH || top.score.kind === 'mate' || !live.running)) {
    if (settled?.fen !== fen || top.depth > settled.depth || (!live.running && top.score !== settled.score)) setSettled({ fen, depth: top.depth, score: top.score })
  }
  const score = (settled?.fen === fen && live ? settled.score : null) ?? fallback
  if (score && score !== held) setHeld(score)
  return { score, held }
}
