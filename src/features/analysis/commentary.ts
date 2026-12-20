import { Chess, type Square } from 'chess.js'
import { biggestThreat } from '@/features/chess/exchange'
import { numberedLine, opposite, sideToMove } from '@/features/chess/position'
import { expectedFor, formatScore } from '@/features/engine/score'
import type { MoveClass, MoveJudgement, Score, Side } from '@/types'
import { advantages, listed, mateInOne, moveActions, PIECE_NAMES, points, settledMaterial, sideName } from './boardFacts'
import type { PlayedPly } from './judge'
import { mateFor } from './method'

export type CommentaryKind =
  /** Why the move got its class. */
  | 'why'
  /** What the move does on the board. */
  | 'does'
  | 'material'
  /** What the opponent can do now. */
  | 'threat'
  | 'alternative'
  /** How the evaluation changed, and what supports it. */
  | 'change'

export interface Commentary {
  headline: string
  points: { kind: CommentaryKind; text: string }[]
  /** True while the engine has not judged the move yet. The points then come from the board alone. */
  pending: boolean
}

const percent = (value: number) => `${Math.round(value * 100)}%`
const article = (label: string) => (/^[aeiou]/i.test(label) ? 'an' : 'a')
const NOUNS: Record<MoveClass, string> = {
  brilliant: 'brilliant move',
  great: 'great move',
  best: 'best move',
  excellent: 'excellent move',
  good: 'good move',
  book: 'book move',
  inaccuracy: 'inaccuracy',
  mistake: 'mistake',
  missed: 'missed opportunity',
  blunder: 'blunder',
}
const shown = (line: readonly string[]) => line.slice(0, 6)

export function moveLabel(fenBefore: string, san: string): string {
  return `${fenBefore.split(' ')[5]}${sideToMove(fenBefore) === 'w' ? '.' : '...'} ${san}`
}

const does = (fenBefore: string, move: PlayedPly) => ({ kind: 'does' as const, text: `The move ${listed(moveActions(fenBefore, move))}.` })

/** What can be said about a move before the engine has judged it. */
export function describeMove(fenBefore: string, move: PlayedPly): Commentary {
  return { headline: moveLabel(fenBefore, move.san), points: [does(fenBefore, move)], pending: true }
}

/**
 * Explains a judged move. Every statement comes from the judgement (Stockfish) or from
 * the board (boardFacts.ts). Moves are only named when the engine gave them or when they
 * were found by checking all legal moves.
 */
export function explainMove(move: MoveJudgement): Commentary {
  const played = { san: move.san, uci: move.uci, fen: move.fenAfter }
  const list: Commentary['points'] = [{ kind: 'why', text: why(move) }, does(move.fenBefore, played)]
  const add = (kind: CommentaryKind, text: string | null) => text && list.push({ kind, text })
  if (!move.san.endsWith('#')) {
    add('material', material(move))
    add('threat', threat(move))
  }
  add('alternative', alternative(move))
  add('change', change(move))
  const noun = NOUNS[move.classification]
  const superlative = move.classification === 'best' ? 'the' : article(noun)
  return { headline: `${moveLabel(move.fenBefore, move.san)} is ${superlative} ${noun}`, points: list, pending: false }
}

/** Reviews saved by older versions do not hold these values, so they are derived. */
function expected(move: MoveJudgement): { before: number; after: number } {
  const after = move.expectedAfter ?? expectedFor(move.score, move.side)
  return { after, before: move.expectedBefore ?? Math.min(1, after + move.loss) }
}

function why(move: MoveJudgement): string {
  const { before, after } = expected(move)
  const me = sideName(move.side)
  const rival = sideName(opposite(move.side))
  const second = !move.secondSan
    ? null
    : move.gap < 0.02
      ? `${move.secondSan} was about as good`
      : `${move.secondSan}, the next best move, would have left ${percent(Math.max(0, before - move.gap))}`
  if (move.san.endsWith('#')) return 'It ends the game at once.'
  if (move.forced) return 'It was the only legal move, so there was nothing to decide.'
  switch (move.classification) {
    case 'brilliant':
      return `It offers ${points(move.offered ?? 0)} of material, and Stockfish finds no refutation: ${me}'s expected score is ${percent(after)} against the best defense.${second ? ` ${second}.` : ''}`
    case 'great':
      return `It is the only move that keeps ${me}'s expected score at ${percent(before)}.${second ? ` ${second}.` : ''}`
    case 'book':
      return move.loss <= 0.02 ? 'It is a known opening move, and Stockfish sees nothing wrong with it.' : `It is a known opening move. Stockfish rates it ${percent(move.loss)} below its own choice, which is normal for an opening that accepts some risk.`
    case 'best':
      if (move.bestUci !== move.uci) return 'It is as good as Stockfish\'s own choice.'
      return move.gap < 0.02 ? 'It is Stockfish\'s first choice, although other moves were about as good.' : `It is Stockfish's first choice.${second ? ` ${second}.` : ''}`
    case 'excellent':
    case 'good': {
      const delay = mateDelay(move)
      if (delay) return delay
      return `It gives away ${move.loss < 0.01 ? 'less than 1%' : percent(move.loss)} of the expected score${pawns(move)}.`
    }
    case 'missed':
      if (move.missedMateIn) return `${me} had a forced mate in ${move.missedMateIn} and let it go. The position is still playable, with an expected score of ${percent(after)}.`
      return `${rival}'s last move was an error worth an expected score of ${percent(before)} for ${me}. This move does not use it, and the chance shrinks to ${percent(after)}.`
    default: {
      const drop = `It lowers ${me}'s expected score from ${percent(before)} to ${percent(after)}${pawns(move)}.`
      const mated = mateFor(move.score, opposite(move.side))
      if (mated && mated > 0) return `${drop} ${rival} now has a forced mate in ${mated}.`
      if (move.missedMateIn) return `${drop} ${me} had a forced mate in ${move.missedMateIn}.`
      return drop
    }
  }
}

function mateDelay(move: MoveJudgement): string | null {
  const before = move.previousScore && mateFor(move.previousScore, move.side)
  const after = mateFor(move.score, move.side)
  if (!before || !after || before < 0 || after < 0) return null
  return `It still forces mate, now in ${after}, but there was a faster mate in ${before}.`
}

const pawns = (move: MoveJudgement) => (move.cpLoss ? `, about ${(move.cpLoss / 100).toFixed(1)} pawns` : '')

function material(move: MoveJudgement): string | null {
  const me = sideName(move.side)
  const line = settledMaterial(move.fenBefore, [move.san, ...move.replyLine], move.side)
  const offered = move.offered ?? 0
  if (move.isSacrifice && offered >= 2) {
    const target = biggestThreat(move.fenAfter).square
    const piece = target ? new Chess(move.fenAfter).get(target as Square) : undefined
    const what = piece ? `the ${PIECE_NAMES[piece.type]} on ${target}` : points(offered)
    const mates = (mateFor(move.score, move.side) ?? 0) > 0
    const outcome = mates ? ' Whatever happens, the attack ends in checkmate.' : !line ? '' : line.mate ? ' In Stockfish\'s main line the game ends in checkmate.' : line.gain >= 0 ? ' In Stockfish\'s main line the material comes back.' : ` In Stockfish's main line ${me} stays ${points(-line.gain)} down and has other compensation.`
    return `${me} sacrifices: ${sideName(opposite(move.side))} can take ${what}.${outcome}`
  }
  if (!line || line.mate) return null
  const after = line.plies > 1 ? ` after ${numberedLine(move.fenBefore, [move.san, ...move.replyLine].slice(0, line.plies))}` : ''
  if (line.gain > 0) return `${me} wins ${points(line.gain)} of material${after}.`
  if (line.gain < 0) return `${me} loses ${points(-line.gain)} of material${after}.`
  return move.san.includes('x') ? `The capture is an even trade${after}.` : null
}

function threat(move: MoveJudgement): string | null {
  const rival = sideName(opposite(move.side))
  const reply = move.replyLine[0]
  const mates = mateInOne(move.fenAfter)
  if (mates) return `${rival} can give checkmate at once with ${mates}.`
  if (!reply) return null
  const mated = mateFor(move.score, opposite(move.side))
  if (mated && mated < 0) return `${rival} cannot avoid checkmate, which follows in ${-mated}. Stockfish expects ${reply}.`
  if (mated) return `${rival} can force checkmate in ${mated}, starting with ${reply}.`
  const chess = new Chess(move.fenAfter)
  if (chess.inCheck()) return `${rival} has to answer the check. Stockfish expects ${reply}.`
  const danger = biggestThreat(move.fenAfter)
  if (danger.square && danger.gain >= 1) {
    const what = `the ${PIECE_NAMES[chess.get(danger.square as Square)!.type]} on ${danger.square}`
    return reply.includes(`x${danger.square}`)
      ? `${rival} threatens ${what}: Stockfish's main line is ${numberedLine(move.fenAfter, shown(move.replyLine))}.`
      : `${rival} could take ${what}, but Stockfish considers ${reply} stronger.`
  }
  return `${rival} has no capture that wins material right now. Stockfish expects ${numberedLine(move.fenAfter, move.replyLine.slice(0, 3))}.`
}

function alternative(move: MoveJudgement): string | null {
  if (!move.bestSan || move.forced || move.bestUci === move.uci || move.classification === 'best') return null
  const { before } = expected(move)
  const line = settledMaterial(move.fenBefore, move.bestLine, move.side)
  const gain = line?.mate ? ' and ends in checkmate' : line && line.gain > 0 ? ` and wins ${points(line.gain)} of material` : ''
  const result = move.missedMateIn ? ` It forces mate in ${move.missedMateIn}.` : ` It keeps ${percent(before)}${gain}.`
  return `Stockfish preferred ${numberedLine(move.fenBefore, shown(move.bestLine))}.${result}`
}

function change(move: MoveJudgement): string | null {
  const { score, previousScore } = move
  if (score.kind === 'mate' && score.moves === 0) return null
  const from = previousScore ? formatScore(previousScore) : null
  const to = formatScore(score)
  const moved = from === null || from === to ? `The evaluation is ${to}.` : `The evaluation went from ${from} to ${to}.`
  return `${moved} ${support(move.fenAfter, score)}`.trim()
}

/** Names what stands behind an evaluation instead of only repeating who is better. */
export function support(fen: string, score: Score): string {
  if (score.kind === 'mate') return score.moves === 0 ? '' : `${sideName(score.winner)} has a forced mate in ${score.moves}.`
  const level = Math.abs(score.cp) < 35
  const ahead: Side = score.cp >= 0 ? 'w' : 'b'
  const strong = advantages(fen, ahead).slice(0, 3)
  const weak = advantages(fen, opposite(ahead)).slice(0, 2)
  if (level) {
    if (!strong.length && !weak.length) return 'The position is level, and neither side has a visible advantage.'
    const parts = [strong.length && `${sideName(ahead)} has ${listed(strong)}`, weak.length && `${sideName(opposite(ahead))} has ${listed(weak)}`].filter(Boolean)
    return `The position is level: ${parts.join(', while ')}.`
  }
  const size = Math.abs(score.cp) < 100 ? 'slightly better' : Math.abs(score.cp) < 250 ? 'clearly better' : 'winning'
  const name = sideName(ahead)
  const against = weak.length ? ` Against that, ${sideName(opposite(ahead))} has ${listed(weak)}.` : ''
  if (!strong.length) return `${name} is ${size}, but no simple feature of the board shows why. The reason lies in the engine line.${against}`
  return `${name} is ${size}. On the board, ${name} has ${listed(strong)}.${against}`
}
