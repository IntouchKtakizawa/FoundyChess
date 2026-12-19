import { playMove } from '@/features/chess/position'
import type { PuzzleData } from '@/features/puzzles/data'
import { startPuzzle } from '@/features/puzzles/session'

export interface CalculationCheck {
  /** One entry per move of the solution. `given` is null when the line stopped earlier. */
  steps: { expected: string; given: string | null; own: boolean; correct: boolean }[]
  /** Own moves that matched, counted until the first difference. */
  matched: number
  own: number
  success: boolean
}

/** Adds a typed move to a line without showing the position on a board. */
export function extendLine(fen: string, line: readonly string[], move: string): string[] | null {
  let at = fen
  for (const san of line) at = playMove(at, san)!.fen
  const made = playMove(at, move)
  return made ? [...line, made.san] : null
}

export function checkCalculation(puzzle: PuzzleData, line: readonly string[]): CalculationCheck {
  const start = startPuzzle(puzzle)
  let fen = start.fen
  let onTrack = true
  const steps = puzzle.moves.slice(1).map((uci, index) => {
    const made = playMove(fen, uci)!
    fen = made.fen
    const given = line[index] ?? null
    // After a different reply the remaining moves answer another position.
    const correct = onTrack && given === made.san
    if (!correct) onTrack = false
    return { expected: made.san, given, own: index % 2 === 0, correct }
  })
  const own = steps.filter((step) => step.own)
  const matched = own.filter((step) => step.correct).length
  return { steps, matched, own: own.length, success: matched === own.length }
}
