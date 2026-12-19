import type { Score, Side } from '@/types'

/** UCI scores are from the side to move. Everything else in the app is from White's side. */
export function fromUci(kind: 'cp' | 'mate', value: number, turn: Side): Score {
  if (kind === 'cp') return { kind: 'cp', cp: turn === 'w' ? value || 0 : -value || 0 }
  // "mate 0" means the side to move has already been mated.
  const moverWins = value > 0
  return { kind: 'mate', moves: Math.abs(value), winner: moverWins ? turn : turn === 'w' ? 'b' : 'w' }
}

/** "+1.2", "-0.4", "0.0", "M3" for White, "-M3" for Black, "#" once mate is on the board. */
export function formatScore(score: Score): string {
  if (score.kind === 'mate') {
    if (score.moves === 0) return score.winner === 'w' ? '1-0' : '0-1'
    return `${score.winner === 'b' ? '-' : ''}M${score.moves}`
  }
  const pawns = score.cp / 100
  const text = Math.abs(pawns).toFixed(Math.abs(pawns) >= 10 ? 0 : 1)
  if (Number(text) === 0) return '0.0'
  return `${pawns > 0 ? '+' : '-'}${text}`
}

/** A plain sentence for the same number. */
export function describeScore(score: Score): string {
  const name = (side: Side) => (side === 'w' ? 'White' : 'Black')
  if (score.kind === 'mate') {
    return score.moves === 0 ? `${name(score.winner)} has delivered checkmate` : `${name(score.winner)} mates in ${score.moves}`
  }
  const size = Math.abs(score.cp)
  if (size < 35) return 'The position is level'
  const side = name(score.cp > 0 ? 'w' : 'b')
  if (size < 100) return `${side} is slightly better`
  if (size < 250) return `${side} is clearly better`
  return `${side} is winning`
}

/**
 * Scale of the centipawn to expected-score curve. With 0.0035 a one-pawn edge maps to
 * 0.59 and a three-pawn edge to 0.74. It is a modeling choice, see docs/ANALYSIS.md.
 */
export const EXPECTED_SCALE = 0.0035

/** Expected result for White between 0 (loss) and 1 (win), draws counting half. */
export function expectedWhite(score: Score): number {
  if (score.kind === 'mate') return score.winner === 'w' ? 1 : 0
  return 1 / (1 + Math.exp(-EXPECTED_SCALE * score.cp))
}

export function expectedFor(score: Score, side: Side): number {
  const white = expectedWhite(score)
  return side === 'w' ? white : 1 - white
}
