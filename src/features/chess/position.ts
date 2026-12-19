import { Chess, validateFen, type Square } from 'chess.js'
import type { Side } from '@/types'

export const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'

export const PIECE_VALUES: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 }

/** First four FEN fields: what defines "the same position" for repetition and openings. */
export function positionKey(fen: string): string {
  return fen.split(' ').slice(0, 4).join(' ')
}

export function sideToMove(fen: string): Side {
  return fen.split(' ')[1] === 'b' ? 'b' : 'w'
}

export function opposite(side: Side): Side {
  return side === 'w' ? 'b' : 'w'
}

export type FenCheck = { ok: true; fen: string } | { ok: false; error: string }

/**
 * Validates a FEN beyond syntax. chess.js accepts positions where the side that
 * just moved is still in check, which no legal game can reach and which makes
 * Stockfish misbehave, so those are rejected here.
 */
export function checkFen(input: string): FenCheck {
  const parts = input.trim().split(/\s+/)
  if (!parts[0]) return { ok: false, error: 'Enter a FEN to continue.' }
  if (parts.length === 1) parts.push('w')
  if (parts.length === 2) parts.push('-')
  if (parts.length === 3) parts.push('-')
  if (parts.length === 4) parts.push('0')
  if (parts.length === 5) parts.push('1')
  const fen = parts.join(' ')

  const syntax = validateFen(fen)
  if (!syntax.ok) {
    return { ok: false, error: (syntax.error ?? 'This FEN is not valid.').replace(/^Invalid FEN: /, 'Invalid FEN: ') }
  }
  let chess: Chess
  try {
    chess = new Chess(fen)
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : 'This FEN is not valid.' }
  }
  const turn = chess.turn()
  const waiting = opposite(turn)
  const king = chess.findPiece({ type: 'k', color: waiting })[0]
  if (king && chess.isAttacked(king, turn)) {
    return {
      ok: false,
      error: `${waiting === 'w' ? 'White' : 'Black'} is in check but it is ${turn === 'w' ? 'White' : 'Black'}'s turn. Change the side to move or the position.`,
    }
  }
  for (const color of ['w', 'b'] as const) {
    const count = chess.board().flat().filter((piece) => piece?.color === color).length
    if (count > 16) return { ok: false, error: `${color === 'w' ? 'White' : 'Black'} has more than 16 pieces.` }
  }
  return { ok: true, fen: chess.fen() }
}

export type Ending =
  | { over: false; check: boolean }
  | {
      over: true
      check: boolean
      reason: 'checkmate' | 'stalemate' | 'threefold' | 'fifty-move' | 'insufficient'
      winner: Side | null
    }

/**
 * Status of the last position in `fens`. The full path is needed because
 * repetition depends on history, which a single FEN does not carry.
 */
export function positionStatus(fens: readonly string[]): Ending {
  const fen = fens[fens.length - 1] ?? START_FEN
  const chess = new Chess(fen)
  const check = chess.inCheck()
  if (chess.isCheckmate()) return { over: true, check, reason: 'checkmate', winner: opposite(chess.turn()) }
  if (chess.isStalemate()) return { over: true, check, reason: 'stalemate', winner: null }
  if (chess.isInsufficientMaterial()) return { over: true, check, reason: 'insufficient', winner: null }
  const key = positionKey(fen)
  let seen = 0
  for (const past of fens) if (positionKey(past) === key) seen += 1
  if (seen >= 3) return { over: true, check, reason: 'threefold', winner: null }
  if (chess.isDrawByFiftyMoves()) return { over: true, check, reason: 'fifty-move', winner: null }
  return { over: false, check }
}

/** Threefold repetition and the fifty-move rule must be claimed. Until then the game goes on. */
export const isClaimable = (ending: Ending): boolean => ending.over && (ending.reason === 'threefold' || ending.reason === 'fifty-move')

export const ENDING_TEXT: Record<Extract<Ending, { over: true }>['reason'], string> = {
  checkmate: 'Checkmate',
  stalemate: 'Draw by stalemate',
  threefold: 'Draw by threefold repetition',
  'fifty-move': 'Draw by the fifty-move rule',
  insufficient: 'Draw by insufficient material',
}

/** Legal destinations from a square, with capture information for the board hints. */
export function legalTargets(fen: string, from: string): { to: string; capture: boolean; promotion: boolean }[] {
  const chess = new Chess(fen)
  const seen = new Map<string, { to: string; capture: boolean; promotion: boolean }>()
  for (const move of chess.moves({ square: from as Square, verbose: true })) {
    seen.set(move.to, { to: move.to, capture: move.isCapture() || move.isEnPassant(), promotion: move.isPromotion() })
  }
  return [...seen.values()]
}

export interface PlayedMove {
  san: string
  uci: string
  fen: string
  from: string
  to: string
}

/** Plays SAN or UCI. Returns null when the move is not legal. */
export function playMove(fen: string, move: string): PlayedMove | null {
  const chess = new Chess(fen)
  const uci = /^([a-h][1-8])([a-h][1-8])([qrbn])?$/i.exec(move.trim())
  try {
    const made = uci
      ? chess.move({ from: uci[1]!.toLowerCase(), to: uci[2]!.toLowerCase(), promotion: uci[3]?.toLowerCase() })
      : chess.move(move.trim(), { strict: false })
    // chess.js also plays the null move "--", which is notation and not a move.
    if (made.san === '--') return null
    // chess.js silently accepts a UCI pawn move to the last rank without a piece.
    if (uci && made.promotion && !uci[3]) return null
    return { san: made.san, uci: made.from + made.to + (made.promotion ?? ''), fen: chess.fen(), from: made.from, to: made.to }
  } catch {
    return null
  }
}

/** Converts a UCI line to SAN, stopping at the first move that is not legal. */
export function lineToSan(fen: string, line: readonly string[], limit = 12): string[] {
  const out: string[] = []
  let current = fen
  for (const uci of line.slice(0, limit)) {
    const made = playMove(current, uci)
    if (!made) break
    out.push(made.san)
    current = made.fen
  }
  return out
}

/** "12. Nf3 Nc6 13. d4", numbered correctly from whichever side is to move. */
export function numberedLine(fen: string, sans: readonly string[]): string {
  const fields = fen.split(' ')
  let side = fields[1] === 'b' ? 'b' : 'w'
  let number = Number(fields[5]) || 1
  return sans
    .map((san, index) => {
      const prefix = side === 'w' ? `${number}. ` : index === 0 ? `${number}... ` : ''
      if (side === 'b') number += 1
      side = side === 'w' ? 'b' : 'w'
      return prefix + san
    })
    .join(' ')
}

/** Square of the king that is in check, if any. */
export function checkedKing(fen: string): string | null {
  const chess = new Chess(fen)
  if (!chess.inCheck()) return null
  return chess.findPiece({ type: 'k', color: chess.turn() })[0] ?? null
}

export function materialBalance(fen: string): number {
  let total = 0
  for (const char of fen.split(' ')[0] ?? '') {
    const value = PIECE_VALUES[char.toLowerCase()]
    if (value) total += char === char.toLowerCase() ? -value : value
  }
  return total
}
