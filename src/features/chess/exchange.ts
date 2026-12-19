import { Chess, type Move, type Square } from 'chess.js'
import { PIECE_VALUES } from './position'

/**
 * Best material the side to move can win by capturing on `square`, assuming both
 * sides recapture with their least valuable piece and may stop at any time. Only
 * legal captures are played, so pins and overloaded kings are respected.
 */
export function exchangeGain(fen: string, square: string): number {
  const chess = new Chess(fen)
  return search(chess, square as Square)
}

function search(chess: Chess, square: Square): number {
  const target = chess.get(square)
  if (!target || target.color === chess.turn()) return 0
  let cheapest: Move | null = null
  for (const from of chess.attackers(square, chess.turn())) {
    if (cheapest && rank(chess.get(from)!.type) >= rank(cheapest.piece)) continue
    const legal = chess
      .moves({ square: from, verbose: true })
      .find((move) => move.to === square && (!move.promotion || move.promotion === 'q'))
    if (legal) cheapest = legal
  }
  if (!cheapest) return 0
  chess.move({ from: cheapest.from, to: cheapest.to, promotion: cheapest.promotion })
  const gain = PIECE_VALUES[target.type]! - search(chess, square)
  chess.undo()
  return Math.max(0, gain)
}

/** The king captures last. */
function rank(type: string): number {
  return type === 'k' ? 100 : PIECE_VALUES[type]!
}

/** Most material the side to move can win with a single capture sequence, and where. */
export function biggestThreat(fen: string): { gain: number; square: string | null } {
  const chess = new Chess(fen)
  const side = chess.turn()
  let best: { gain: number; square: string | null } = { gain: 0, square: null }
  for (const piece of chess.board().flat()) {
    if (!piece || piece.color === side || piece.type === 'k') continue
    if (PIECE_VALUES[piece.type]! <= best.gain) continue
    const gain = search(chess, piece.square)
    if (gain > best.gain) best = { gain, square: piece.square }
  }
  return best
}
