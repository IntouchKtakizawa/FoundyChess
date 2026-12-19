import { useCallback } from 'react'
import { useStore } from '@/contexts/AccountContext'
import type { PuzzleData } from '@/features/puzzles/data'
import { nextLevel, puzzleProgress } from '@/features/puzzles/level'
import type { PuzzleAttempt } from '@/types'
import { newId } from '@/utils'

/** Stores an attempt. Only the first meeting with a puzzle moves the puzzle level. */
export function usePuzzleRecorder() {
  const store = useStore()
  return useCallback(
    async (puzzle: PuzzleData, mode: PuzzleAttempt['mode'], result: { solved: boolean; usedHint: boolean }) => {
      const progress = puzzleProgress(await store.load('attempts'))
      const rated = !progress.seen.has(puzzle.id)
      const now = Date.now()
      const attempt: PuzzleAttempt = {
        id: newId('attempt'),
        updatedAt: now,
        puzzleId: puzzle.id,
        puzzleRating: puzzle.rating,
        themes: puzzle.themes,
        solved: result.solved,
        usedHint: result.usedHint,
        rated,
        levelAfter: rated ? nextLevel(progress.level, puzzle.rating, result, progress.rated) : progress.level,
        mode,
        attemptedAt: now,
      }
      await store.put('attempts', attempt)
      return { before: progress.level, after: attempt.levelAfter, rated }
    },
    [store],
  )
}
