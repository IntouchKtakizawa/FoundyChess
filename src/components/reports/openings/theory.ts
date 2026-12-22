import { parsePgn } from '@/features/chess/pgn'
import { START_FEN } from '@/features/chess/position'
import { mainline } from '@/features/chess/tree'
import type { OpeningBook } from '@/features/openings/book'
import type { StoredGame } from '@/types'

const FALLBACK_PLIES = 8

/**
 * The last position of a game that still has an opening name, and the moves that led to it. Without
 * a book or a name it is the position after four moves. Games from a set-up position have no line.
 */
export function theoryLine(game: StoredGame, book: OpeningBook | null): { fen: string; moves: string[]; named: boolean } {
  try {
    const line = mainline(parsePgn(game.pgn))
    let at = book ? Math.min(line.length, 60) - 1 : -1
    while (at > 0 && !book!.nameAt(line[at]!.fen)) at -= 1
    const named = at > 0
    if (!named) at = Math.min(FALLBACK_PLIES, line.length - 1)
    return { fen: line[at]!.fen, moves: line[0]!.fen === START_FEN ? line.slice(1, at + 1).map((node) => node.san) : [], named }
  } catch {
    return { fen: START_FEN, moves: [], named: false }
  }
}
