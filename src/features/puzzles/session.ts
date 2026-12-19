import { Chess } from 'chess.js'
import { lineToSan, materialBalance, numberedLine, opposite, playMove, sideToMove } from '@/features/chess/position'
import type { Side } from '@/types'
import { PUZZLE_THEMES, themeLabel, type PuzzleData } from './data'

export interface PuzzleState {
  puzzle: PuzzleData
  side: Side
  /** Position with the user to move, or the final position. */
  fen: string
  /** Number of puzzle moves already on the board, the opponent's first move included. */
  step: number
  lastMove: string
  status: 'playing' | 'solved' | 'failed'
  wrongMove: string | null
  hints: 0 | 1 | 2
}

export function startPuzzle(puzzle: PuzzleData): PuzzleState {
  const first = playMove(puzzle.fen, puzzle.moves[0]!)
  if (!first) throw new Error(`Puzzle ${puzzle.id} has an illegal first move.`)
  return { puzzle, side: sideToMove(first.fen), fen: first.fen, step: 1, lastMove: first.uci, status: 'playing', wrongMove: null, hints: 0 }
}

/**
 * Plays the user's move and the scripted reply. Any move that gives checkmate is
 * accepted, because a different mate is never a mistake.
 */
export function answer(state: PuzzleState, uci: string): PuzzleState {
  if (state.status !== 'playing') return state
  const played = playMove(state.fen, uci)
  if (!played) return state
  const mate = new Chess(played.fen).isCheckmate()
  if (played.uci !== state.puzzle.moves[state.step] && !mate) return { ...state, status: 'failed', wrongMove: played.uci }
  const step = state.step + 1
  const reply = mate ? undefined : state.puzzle.moves[step]
  if (!reply) return { ...state, fen: played.fen, lastMove: played.uci, step, status: 'solved' }
  const answered = playMove(played.fen, reply)!
  return { ...state, fen: answered.fen, lastMove: answered.uci, step: step + 1 }
}

export const expectedMove = (state: PuzzleState) => state.puzzle.moves[state.step] ?? null

/** All positions of the solution, for stepping through it afterwards. */
export function solutionPositions(puzzle: PuzzleData): { fen: string; uci: string; san: string }[] {
  const out: { fen: string; uci: string; san: string }[] = []
  let fen = puzzle.fen
  for (const uci of puzzle.moves) {
    const made = playMove(fen, uci)
    if (!made) break
    out.push({ fen: made.fen, uci: made.uci, san: made.san })
    fen = made.fen
  }
  return out
}

/** Explains the solution from facts: the moves, the material result and the tagged motifs. */
export function explainPuzzle(puzzle: PuzzleData): string[] {
  const start = startPuzzle(puzzle)
  const positions = solutionPositions(puzzle)
  const final = positions.at(-1)!.fen
  const side = start.side === 'w' ? 'White' : 'Black'
  const text = [`The solution is ${numberedLine(start.fen, lineToSan(start.fen, puzzle.moves.slice(1), 30))}.`]
  if (new Chess(final).isCheckmate()) {
    text.push(`${side} gives checkmate.`)
  } else {
    const change = materialBalance(final) - materialBalance(start.fen)
    const gain = start.side === 'w' ? change : -change
    if (gain > 0) text.push(`${side} comes out ${gain} ${gain === 1 ? 'point' : 'points'} of material ahead compared with the puzzle position.`)
    else if (puzzle.themes.includes('defensiveMove')) text.push(`The other moves would have let ${opposite(start.side) === 'w' ? 'White' : 'Black'} break through.`)
    else text.push('The gain is positional: the resulting position is clearly better than after any other move.')
  }
  const motifs = PUZZLE_THEMES.filter((theme) => puzzle.themes.includes(theme.id))
  for (const motif of motifs.slice(0, 2)) text.push(`${themeLabel(motif.id)}: ${motif.description}`)
  return text
}
