import { positionKey } from '@/features/chess/position'

/** One position on the way from the start of a game to the position on the board. */
export interface PathStep {
  fen: string
  /** The move that led here. Empty for the first position. */
  uci: string
  san: string
}

export interface PositionIdentity {
  /** Equal for two positions exactly when the engine would be asked the same question. */
  id: string
  fen: string
  /** Set only when earlier repetitions can change the evaluation. */
  history?: { fen: string; moves: string[] }
}

/**
 * Identifies the last position of `path`.
 *
 * The FEN alone is not enough: with a position already on the board twice, a third time
 * is a draw, so the same FEN can be winning in one game and drawn in another. The halfmove
 * clock counts as well, because of the fifty-move rule. The move number does not.
 */
export function identify(path: readonly PathStep[]): PositionIdentity {
  const last = path[path.length - 1]!
  const clock = halfmoves(last.fen)
  // Captures and pawn moves cannot be undone, so older positions can never come back.
  const start = Math.max(0, path.length - 1 - clock)
  const counts = new Map<string, number>()
  for (const step of path.slice(start)) {
    const key = positionKey(step.fen)
    counts.set(key, (counts.get(key) ?? 0) + 1)
  }
  const repeated = [...counts].filter(([, count]) => count >= 2).map(([key]) => key).sort()
  const id = `${positionKey(last.fen)} ${clock}${repeated.length ? `|${repeated.join('|')}` : ''}`
  if (!repeated.length) return { id, fen: last.fen }
  return { id, fen: last.fen, history: { fen: path[start]!.fen, moves: path.slice(start + 1).map((step) => step.uci) } }
}

const halfmoves = (fen: string) => Number(fen.split(' ')[4]) || 0
