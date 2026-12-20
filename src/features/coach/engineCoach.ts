import { support } from '@/features/analysis/commentary'
import { biggestThreat } from '@/features/chess/exchange'
import { materialBalance, numberedLine, playMove, sideToMove } from '@/features/chess/position'
import { Chess, type Square } from 'chess.js'
import { describeScore } from '@/features/engine/score'
import type { Side } from '@/types'
import { isPoor, type CoachAnswer, type CoachFacts, type CoachProvider, type CoachQuestion } from './types'

const NAMES: Record<string, string> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' }
const sideName = (side: Side) => (side === 'w' ? 'White' : 'Black')
const percent = (value: number) => `${Math.round(value * 100)}%`

/** Material won by `side` at the end of a line, and whether the line ends in mate. */
function lineOutcome(fen: string, sans: readonly string[], side: Side): { material: number; mate: boolean } {
  let current = fen
  for (const san of sans) current = playMove(current, san)?.fen ?? current
  const change = materialBalance(current) - materialBalance(fen)
  return { material: side === 'w' ? change : -change, mate: new Chess(current).isCheckmate() }
}

function loosePiece(fen: string): string | null {
  const threat = biggestThreat(fen)
  if (threat.gain < 2 || !threat.square) return null
  const piece = new Chess(fen).get(threat.square as Square)
  return piece ? `the ${NAMES[piece.type]} on ${threat.square}` : null
}

/** An engine line always ends on a complete exchange more often when it has an even length. */
const shown = (line: readonly string[]) => line.slice(0, 6)

function why(facts: CoachFacts): string[] {
  const move = facts.move!
  const mover = sideToMove(move.fenBefore)
  const rival: Side = mover === 'w' ? 'b' : 'w'
  if (move.commentary) return move.commentary.points.map((point) => point.text)
  if (!isPoor(facts)) {
    const text = [`${move.label} keeps ${sideName(mover)}'s expected score at ${percent(move.expectedAfter)}.`]
    if (move.bestSan === move.san) text.push('It is also the engine\'s first choice.')
    else if (move.bestSan) text.push(`The engine slightly prefers ${move.bestSan}.`)
    return text
  }
  const text = [`${move.label} lowers ${sideName(mover)}'s expected score from ${percent(move.expectedBefore)} to ${percent(move.expectedAfter)}.`]
  if (move.missedMateIn) text.push(`${sideName(mover)} had a forced mate in ${move.missedMateIn}, and this move lets it go.`)
  const loose = loosePiece(move.fenAfter)
  if (loose) text.push(`It leaves ${loose} open to capture.`)
  if (move.replyLine.length) {
    const reply = shown(move.replyLine)
    const outcome = lineOutcome(move.fenAfter, reply, rival)
    const result = outcome.mate
      ? ` That line ends in checkmate.`
      : outcome.material >= 1
        ? ` At the end of that line ${sideName(rival)} is ${outcome.material} ${outcome.material === 1 ? 'point' : 'points'} of material up on the position now.`
        : ''
    text.push(`The strongest reply is ${numberedLine(move.fenAfter, reply)}.${result}`)
  }
  return text
}

function alternative(facts: CoachFacts): string[] {
  const move = facts.move!
  if (!move.bestSan) return ['The engine found no alternative in this position.']
  return [
    `The engine recommends ${move.bestSan}, which keeps the expected score at ${percent(move.expectedBefore)}.`,
    `Its main line is ${numberedLine(move.fenBefore, shown(move.bestLine))}.`,
  ]
}

function sacrifice(facts: CoachFacts): string[] {
  const move = facts.move!
  const mover = sideToMove(move.fenBefore)
  const text = [`${move.label} gives up material, but ${sideName(mover)}'s expected score stays at ${percent(move.expectedAfter)}.`]
  const loose = loosePiece(move.fenAfter)
  if (loose) text.push(`${sideName(mover === 'w' ? 'b' : 'w')} can take ${loose}.`)
  if (move.replyLine.length) {
    const line = shown(move.replyLine)
    const outcome = lineOutcome(move.fenAfter, line, mover)
    text.push(
      `After the best defence, ${numberedLine(move.fenAfter, line)}, ${outcome.mate ? 'the game ends in checkmate.' : 'the engine still approves of the attack.'}`,
    )
  }
  return text
}

function plan(facts: CoachFacts): string[] {
  if (!facts.score || !facts.mainLine.length) return ['Turn on the engine to get a line for this position.']
  return [
    support(facts.fen, facts.score) || `${describeScore(facts.score)}.`,
    `The engine continues ${numberedLine(facts.fen, shown(facts.mainLine))}. Play through it on the board to see what each move prepares.`,
  ]
}

/** Explanations written from engine facts with fixed rules. Works offline and needs no API. */
export const engineCoach: CoachProvider = {
  id: 'engine-rules',
  questions(facts) {
    const list: CoachQuestion[] = []
    if (facts.move) {
      list.push('why')
      if (isPoor(facts)) list.push('alternative')
      if (facts.move.isSacrifice) list.push('sacrifice')
    }
    list.push('plan')
    return list
  },
  async ask(question, facts): Promise<CoachAnswer> {
    const needsMove = question !== 'plan'
    if (needsMove && !facts.move) return { text: ['Select a reviewed move first.'], origin: 'engine-rules' }
    const text = { why, alternative, sacrifice, plan }[question](facts)
    return { text, origin: 'engine-rules' }
  },
}
