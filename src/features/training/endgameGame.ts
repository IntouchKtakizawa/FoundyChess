import { materialBalance, playMove, positionStatus, sideToMove } from '@/features/chess/position'
import { HOLD_MOVES, type Endgame } from './endgames'
import type { Verdict } from './tablebase'

export interface EndgameState {
  endgame: Endgame
  moves: { san: string; uci: string; fen: string }[]
  outcome: { success: boolean; text: string } | null
}

export const startEndgame = (endgame: Endgame): EndgameState => ({ endgame, moves: [], outcome: null })
export const endgameFens = (state: EndgameState) => [state.endgame.fen, ...state.moves.map((move) => move.fen)]
export const endgameFen = (state: EndgameState) => state.moves.at(-1)?.fen ?? state.endgame.fen

const pieces = (fen: string, side: 'w' | 'b') => [...fen.split(' ')[0]!].filter((char) => /[a-z]/i.test(char) && (char === char.toUpperCase()) === (side === 'w')).map((char) => char.toLowerCase())

export function playEndgame(state: EndgameState, move: string): EndgameState | null {
  if (state.outcome) return null
  const made = playMove(endgameFen(state), move)
  if (!made) return null
  const { endgame } = state
  const next: EndgameState = { ...state, moves: [...state.moves, { san: made.san, uci: made.uci, fen: made.fen }] }
  const status = positionStatus(endgameFens(next))
  if (status.over) {
    const won = status.winner === endgame.side
    if (endgame.goal === 'win') {
      next.outcome = won ? { success: true, text: 'Checkmate. Lesson complete.' } : { success: false, text: status.winner ? 'You were checkmated.' : 'The game is drawn, but this position was winning.' }
    } else {
      next.outcome = status.winner && !won ? { success: false, text: 'You were checkmated. This position could be held.' } : { success: true, text: won ? 'You even won. Lesson complete.' : 'Drawn. You held the position.' }
    }
    return next
  }
  // Judged after the reply, so that a piece that is simply taken does not count.
  const replied = sideToMove(made.fen) === endgame.side
  if (!replied) return next
  if (endgame.until === 'queen') {
    const own = pieces(made.fen, endgame.side)
    const rival = pieces(made.fen, endgame.side === 'w' ? 'b' : 'w')
    const lead = materialBalance(made.fen) * (endgame.side === 'w' ? 1 : -1)
    if (own.includes('q') && !rival.includes('q') && lead >= 4) next.outcome = { success: true, text: 'The pawn has promoted and the rest is easy. Lesson complete.' }
  }
  return next
}

const ownMoveCount = (state: EndgameState) => state.moves.filter((move) => sideToMove(move.fen) !== state.endgame.side).length

/** Applies an exact tablebase result, when one is available, after the player's move. */
export function judgeEndgame(state: EndgameState, verdict: Verdict | null): EndgameState {
  if (state.outcome || verdict === null) return state
  const { goal } = state.endgame
  if (goal === 'win' && verdict !== 'win') {
    return { ...state, outcome: { success: false, text: verdict === 'draw' ? 'That move lets the win slip. With best play it is now a draw.' : 'That move turns the position around. You are now losing.' } }
  }
  if (goal === 'draw' && verdict === 'loss') return { ...state, outcome: { success: false, text: 'That move loses. The position could be held.' } }
  if (goal === 'draw' && ownMoveCount(state) >= HOLD_MOVES) return { ...state, outcome: { success: true, text: `You held for ${HOLD_MOVES} moves and it is still a draw.` } }
  return state
}

/** Goes back to just before the player's last move. */
export function retryLastMove(state: EndgameState): EndgameState {
  let count = state.moves.length
  while (count > 0) {
    count -= 1
    const before = state.moves[count - 1]?.fen ?? state.endgame.fen
    if (sideToMove(before) === state.endgame.side) break
  }
  return { ...state, moves: state.moves.slice(0, count), outcome: null }
}
