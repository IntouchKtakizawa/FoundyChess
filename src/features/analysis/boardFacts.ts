import { Chess, type Color, type PieceSymbol, type Square } from 'chess.js'
import { biggestThreat, exchangeGain } from '@/features/chess/exchange'
import { materialBalance, opposite, PIECE_VALUES, playMove, sideToMove } from '@/features/chess/position'
import type { Side } from '@/types'
import { passTurn, type PlayedPly } from './judge'

/**
 * Observations read directly from the board. Nothing here is an opinion: every sentence
 * follows from legal moves, attacks and piece counts, so it can be checked on the board.
 */

export const PIECE_NAMES: Record<PieceSymbol, string> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' }
export const sideName = (side: Side) => (side === 'w' ? 'White' : 'Black')
const FILES = 'abcdefgh'

interface Placed {
  square: Square
  type: PieceSymbol
  color: Color
}

const placed = (chess: Chess): Placed[] => chess.board().flat().filter((piece) => piece !== null)
const named = (piece: Placed) => `the ${PIECE_NAMES[piece.type]} on ${piece.square}`
export const listed = (items: readonly string[]) => (items.length < 2 ? (items[0] ?? '') : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`)
export const points = (value: number) => `${value} ${value === 1 ? 'point' : 'points'}`

/** A checkmate the side to move can give at once. */
export function mateInOne(fen: string): string | null {
  return new Chess(fen).moves().find((san) => san.endsWith('#')) ?? null
}

/** What the move does, in order of importance. Phrases that continue "The move …". */
export function moveActions(fenBefore: string, move: PlayedPly): string[] {
  const before = new Chess(fenBefore)
  const after = new Chess(move.fen)
  const side = before.turn()
  const from = move.uci.slice(0, 2) as Square
  const to = move.uci.slice(2, 4) as Square
  const piece = before.get(from)!
  if (move.san.endsWith('#')) return ['delivers checkmate']
  const out: string[] = []

  const target = before.get(to)
  if (move.san.startsWith('O-O')) out.push(`castles ${move.san.startsWith('O-O-O') ? 'queenside' : 'kingside'}`)
  else if (target) out.push(`takes the ${PIECE_NAMES[target.type]} on ${to}`)
  else if (move.san.includes('x')) out.push(`takes a pawn en passant on ${to}`)
  if (move.uci.length > 4) out.push(`promotes to a ${PIECE_NAMES[move.uci[4] as PieceSymbol]}`)
  if (after.inCheck()) out.push('gives check')

  const home = side === 'w' ? '1' : '8'
  if (!out.length && (piece.type === 'n' || piece.type === 'b') && from[1] === home && to[1] !== home) out.push(`develops the ${PIECE_NAMES[piece.type]} to ${to}`)
  if (!out.length && piece.type === 'p' && ['d4', 'e4', 'd5', 'e5'].includes(to)) out.push(`takes space in the center with the pawn on ${to}`)

  // Pieces it attacks now and that cannot be held: the exchange on their square wins material.
  const passed = passTurn(move.fen)
  const attacked = placed(after).filter((other) => other.color !== side && other.type !== 'k' && after.attackers(other.square, side).includes(to))
  const loose = passed
    ? attacked.filter((other) => exchangeGain(passed, other.square) >= 1)
    : attacked.filter((other) => PIECE_VALUES[other.type]! > PIECE_VALUES[after.get(to)!.type]! || !after.isAttacked(other.square, opposite(side)))
  // Loose pawns are only worth a word when nothing bigger is attacked.
  const pieces = loose.filter((other) => other.type !== 'p')
  if (pieces.length) out.push(`${pieces.length > 1 ? 'forks' : 'attacks'} ${listed(pieces.map(named))}`)
  else if (loose.length) out.push(`attacks ${named(loose[0]!)}`)
  else if (passed) {
    const opened = biggestThreat(passed)
    if (opened.square && opened.gain >= 2 && exchangeGain(fenBefore, opened.square) < opened.gain) out.push(`opens an attack on ${named({ ...after.get(opened.square as Square)!, square: opened.square as Square })}`)
  }
  const mate = passed && mateInOne(passed)
  if (mate) out.push(`threatens checkmate with ${mate}`)
  const pinned = pinnedBy(after, to)
  if (pinned) out.push(`pins ${named(pinned)} to the king`)

  const saved = savedPiece(fenBefore, move)
  if (saved) out.push(saved)
  if (piece.type === 'p' && move.uci.length === 4 && isPassed(placed(after), { square: to, type: 'p', color: side }) && !isPassed(placed(before), { square: from, type: 'p', color: side })) {
    out.push(`creates a passed pawn on ${to}`)
  }
  if (piece.type === 'r' && from[0] !== to[0] && fileState(placed(after), to[0]!, side) === 'open') out.push(`puts the rook on the open ${to[0]}-file`)
  if (!out.length) out.push(piece.type === 'p' ? `advances the pawn to ${to}` : `moves the ${PIECE_NAMES[piece.type]} from ${from} to ${to}`)
  return out.slice(0, 4)
}

/** A piece of the mover that could be won before the move and no longer can. */
function savedPiece(fenBefore: string, move: PlayedPly): string | null {
  const passed = passTurn(fenBefore)
  if (!passed) return null
  const danger = biggestThreat(passed)
  if (danger.gain < 2 || !danger.square) return null
  const from = move.uci.slice(0, 2)
  const now = danger.square === from ? move.uci.slice(2, 4) : danger.square
  if (exchangeGain(move.fen, now) > 0) return null
  const piece = new Chess(fenBefore).get(danger.square as Square)!
  return `${danger.square === from ? 'moves' : 'protects'} the ${PIECE_NAMES[piece.type]} that was under attack on ${danger.square}`
}

/** The enemy piece that a line piece on `square` pins to its king. */
function pinnedBy(chess: Chess, square: Square): Placed | null {
  const piece = chess.get(square)
  if (!piece || !'brq'.includes(piece.type)) return null
  const king = chess.findPiece({ type: 'k', color: opposite(piece.color) })[0]
  if (!king) return null
  const dx = FILES.indexOf(king[0]!) - FILES.indexOf(square[0]!)
  const dy = Number(king[1]) - Number(square[1])
  const straight = dx === 0 || dy === 0
  if (!straight && Math.abs(dx) !== Math.abs(dy)) return null
  if ((piece.type === 'b' && straight) || (piece.type === 'r' && !straight)) return null
  let found: Placed | null = null
  for (let step = 1; step < Math.max(Math.abs(dx), Math.abs(dy)); step += 1) {
    const at = `${FILES[FILES.indexOf(square[0]!) + Math.sign(dx) * step]}${Number(square[1]) + Math.sign(dy) * step}` as Square
    const between = chess.get(at)
    if (!between) continue
    if (found || between.color === piece.color) return null
    found = { ...between, square: at }
  }
  return found && found.type !== 'p' ? found : null
}

function isPassed(pieces: readonly Placed[], pawn: Placed): boolean {
  const file = FILES.indexOf(pawn.square[0]!)
  const rank = Number(pawn.square[1])
  return !pieces.some((other) => {
    if (other.type !== 'p') return false
    const ahead = pawn.color === 'w' ? Number(other.square[1]) > rank : Number(other.square[1]) < rank
    const distance = Math.abs(FILES.indexOf(other.square[0]!) - file)
    // A pawn of the same side in front blocks the file as well.
    return ahead && (other.color === pawn.color ? distance === 0 : distance <= 1)
  })
}

function fileState(pieces: readonly Placed[], file: string, side: Side): 'open' | 'half' | 'closed' {
  const pawns = pieces.filter((piece) => piece.type === 'p' && piece.square[0] === file)
  if (!pawns.length) return 'open'
  return pawns.some((pawn) => pawn.color === side) ? 'closed' : 'half'
}

/**
 * Material change for `side` along an engine line, measured where no capture is left
 * hanging in the middle. Null when the line never settles.
 */
export function settledMaterial(fen: string, line: readonly string[], side: Side): { gain: number; plies: number; mate: boolean } | null {
  const start = materialBalance(fen)
  let current = fen
  let result: { gain: number; plies: number; mate: boolean } | null = null
  for (const [index, san] of line.entries()) {
    const made = playMove(current, san)
    if (!made) break
    current = made.fen
    const next = line[index + 1]
    const quiet = next ? !next.includes('x') : exchangeGain(current, made.to) === 0
    if (!quiet) continue
    const change = materialBalance(current) - start
    result = { gain: (side === 'w' ? change : -change) || 0, plies: index + 1, mate: san.endsWith('#') }
  }
  return result
}

/** Advantages of one side that can be pointed at on the board, most important first. */
export function advantages(fen: string, side: Side): string[] {
  const chess = new Chess(fen)
  const pieces = placed(chess)
  const rival = opposite(side)
  const own = pieces.filter((piece) => piece.color === side)
  const theirs = pieces.filter((piece) => piece.color === rival)
  const out: string[] = []

  const balance = side === 'w' ? materialBalance(fen) : -materialBalance(fen)
  if (balance > 0) out.push(`${points(balance)} more material`)

  const king = theirs.find((piece) => piece.type === 'k')
  const queens = own.some((piece) => piece.type === 'q')
  if (king) {
    const aimed = kingAttackers(chess, king.square, side)
    if (aimed >= 3) out.push(`${aimed} pieces aimed at the king on ${king.square}`)
    else if (queens && fileState(pieces, king.square[0]!, rival) !== 'closed' && own.some((piece) => 'rq'.includes(piece.type))) {
      out.push(`a target in the king on ${king.square}, which has no pawn in front of it`)
    }
  }

  const minors = (list: readonly Placed[], color: Side) => list.filter((piece) => (piece.type === 'n' || piece.type === 'b') && piece.square[1] !== (color === 'w' ? '1' : '8')).length
  const moveNumber = Number(fen.split(' ')[5]) || 1
  const ahead = minors(own, side) - minors(theirs, rival)
  if (moveNumber <= 15 && ahead >= 2) out.push(`better development (${minors(own, side)} minor pieces out against ${minors(theirs, rival)})`)

  const passers = own.filter((piece) => piece.type === 'p' && isPassed(pieces, piece)).map((piece) => piece.square)
  if (passers.length && !theirs.some((piece) => piece.type === 'p' && isPassed(pieces, piece))) {
    out.push(passers.length === 1 ? `the only passed pawn (${passers[0]})` : `passed pawns on ${listed(passers)}`)
  }

  const other = passTurn(fen)
  if (other) {
    const turn = sideToMove(fen)
    const [mine, rest] = [turn === side ? fen : other, turn === side ? other : fen].map((position) => new Chess(position).moves().length) as [number, number]
    if (mine - rest >= 10) out.push(`more active pieces (${mine} possible moves against ${rest})`)
  }

  const bishops = (list: readonly Placed[]) => list.filter((piece) => piece.type === 'b').length
  if (bishops(own) >= 2 && bishops(theirs) < 2) out.push('the bishop pair')
  const openRooks = (list: readonly Placed[], color: Side) => list.filter((piece) => piece.type === 'r' && fileState(pieces, piece.square[0]!, color) === 'open')
  if (openRooks(own, side).length && !openRooks(theirs, rival).length) out.push(`a rook on the open ${openRooks(own, side)[0]!.square[0]}-file`)
  const weak = (list: readonly Placed[]) => weakPawns(list.filter((piece) => piece.type === 'p'))
  if (weak(theirs) - weak(own) >= 2) out.push('fewer isolated and doubled pawns')
  return out
}

/** Pieces other than pawns and the king that attack a square next to the enemy king. */
function kingAttackers(chess: Chess, king: Square, side: Side): number {
  const file = FILES.indexOf(king[0]!)
  const rank = Number(king[1])
  const found = new Set<string>()
  for (let x = Math.max(0, file - 1); x <= Math.min(7, file + 1); x += 1) {
    for (let y = Math.max(1, rank - 1); y <= Math.min(8, rank + 1); y += 1) {
      for (const from of chess.attackers(`${FILES[x]}${y}` as Square, side)) if (!'pk'.includes(chess.get(from)!.type)) found.add(from)
    }
  }
  return found.size
}

function weakPawns(pawns: readonly Placed[]): number {
  const files = pawns.map((pawn) => FILES.indexOf(pawn.square[0]!))
  return files.filter((file, index) => files.indexOf(file) !== index || !files.some((other) => Math.abs(other - file) === 1)).length
}

