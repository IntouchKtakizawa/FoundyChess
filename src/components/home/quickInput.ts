import { parsePgnBatch } from '@/features/chess/pgn'
import { checkFen } from '@/features/chess/position'
import { mainline, type GameTree } from '@/features/chess/tree'

export type QuickInput =
  | { kind: 'fen'; fen: string }
  | { kind: 'pgn'; tree: GameTree }
  | { kind: 'error'; message: string }

/** Eight ranks separated by slashes: meant as a FEN, even when it is a broken one. */
const FEN_LIKE = /^[pnbrqk1-8]+(\/[pnbrqk1-8]*){4,}/i
const UNREADABLE = 'That is neither a FEN position nor a PGN game.'

/** Works out what was pasted: one position, one game, or something that cannot be opened here. */
export function readQuickInput(text: string): QuickInput {
  const input = text.trim()
  if (!input) return { kind: 'error', message: 'Paste a FEN or PGN first.' }
  if (FEN_LIKE.test(input)) {
    const check = checkFen(input)
    return check.ok ? { kind: 'fen', fen: check.fen } : { kind: 'error', message: check.error }
  }
  try {
    const { games, errors } = parsePgnBatch(input)
    if (games.length + errors.length > 1) return { kind: 'error', message: 'This text holds more than one game. Use Import games for whole files.' }
    const tree = games[0]
    if (!tree) return { kind: 'error', message: errors[0]?.message ?? UNREADABLE }
    if (mainline(tree).length > 1) return { kind: 'pgn', tree }
    const check = tree.headers.FEN ? checkFen(tree.headers.FEN) : null
    return check?.ok ? { kind: 'fen', fen: check.fen } : { kind: 'error', message: UNREADABLE }
  } catch (error) {
    return { kind: 'error', message: error instanceof Error ? error.message : UNREADABLE }
  }
}
