import { materialBalance, ENDING_TEXT, opposite, playMove, positionStatus, sideToMove } from '@/features/chess/position'
import { addMove, annotate, createTree, ROOT, type GameTree } from '@/features/chess/tree'
import type { GameResult, Side } from '@/types'
import { newId } from '@/utils'

export interface PlayConfig {
  mode: 'computer' | 'local'
  level: number
  userSide: Side
  /** Starting time in milliseconds, or 0 for no clock. */
  baseMs: number
  incrementMs: number
  startFen: string
}

export interface PlayedEntry {
  san: string
  uci: string
  fen: string
  /** Mover's clock after the move, in milliseconds. */
  clock: number | null
}

export interface PlayState {
  id: string
  startedAt: number
  config: PlayConfig
  moves: PlayedEntry[]
  clocks: Record<Side, number>
  /** When the side to move started thinking. Null while the clock is stopped. */
  turnSince: number | null
  outcome: { result: GameResult; text: string } | null
  /** Set once the finished game is in the library, so that it is never stored a second time. */
  saved?: boolean
}

export const TIME_CONTROLS = [
  { label: 'No clock', baseMs: 0, incrementMs: 0 },
  { label: '3+2', baseMs: 180_000, incrementMs: 2000 },
  { label: '5+0', baseMs: 300_000, incrementMs: 0 },
  { label: '10+5', baseMs: 600_000, incrementMs: 5000 },
  { label: '30+0', baseMs: 1_800_000, incrementMs: 0 },
] as const

export function newGame(config: PlayConfig, now = Date.now()): PlayState {
  return {
    id: newId(config.mode),
    startedAt: now,
    config,
    moves: [],
    clocks: { w: config.baseMs, b: config.baseMs },
    turnSince: null,
    outcome: null,
  }
}

export const currentFen = (state: PlayState) => state.moves.at(-1)?.fen ?? state.config.startFen
export const allFens = (state: PlayState) => [state.config.startFen, ...state.moves.map((move) => move.fen)]

const won = (side: Side): GameResult => (side === 'w' ? '1-0' : '0-1')
const name = (side: Side) => (side === 'w' ? 'White' : 'Black')

/** Time left for a side, counting the running turn. */
export function remaining(state: PlayState, side: Side, now = Date.now()): number {
  const running = state.turnSince !== null && !state.outcome && sideToMove(currentFen(state)) === side
  return Math.max(0, state.clocks[side] - (running ? Math.max(0, now - state.turnSince!) : 0))
}

export function makeMove(state: PlayState, move: string, now = Date.now()): PlayState | null {
  if (state.outcome) return null
  const fen = currentFen(state)
  const played = playMove(fen, move)
  if (!played) return null
  const mover = sideToMove(fen)
  const timed = state.config.baseMs > 0
  const clocks = { ...state.clocks }
  if (timed) {
    const left = remaining(state, mover, now)
    if (left <= 0) return checkFlag(state, now)
    // The first move is free: clocks start once White has moved.
    clocks[mover] = state.turnSince === null ? left : left + state.config.incrementMs
  }
  const next: PlayState = {
    ...state,
    clocks,
    moves: [...state.moves, { san: played.san, uci: played.uci, fen: played.fen, clock: timed ? clocks[mover] : null }],
    turnSince: timed ? now : null,
  }
  const status = positionStatus(allFens(next))
  if (status.over) {
    next.outcome = { result: status.winner ? won(status.winner) : '1/2-1/2', text: status.winner ? `${name(status.winner)} wins by checkmate` : ENDING_TEXT[status.reason] }
    next.turnSince = null
  }
  return next
}

/** Ends the game when the side to move has no time left. A lone king cannot win on time. */
export function checkFlag(state: PlayState, now = Date.now()): PlayState {
  if (state.outcome || state.config.baseMs === 0) return state
  const side = sideToMove(currentFen(state))
  if (remaining(state, side, now) > 0) return state
  const rival = opposite(side)
  const pieces = currentFen(state).split(' ')[0]!.replace(/[^a-z]/gi, '')
  const rivalPieces = [...pieces].filter((char) => (char === char.toUpperCase() ? 'w' : 'b') === rival)
  const bareKing = rivalPieces.length === 1
  return {
    ...state,
    clocks: { ...state.clocks, [side]: 0 },
    turnSince: null,
    outcome: bareKing
      ? { result: '1/2-1/2', text: `${name(side)} ran out of time, but ${name(rival)} has only a king` }
      : { result: won(rival), text: `${name(rival)} wins on time` },
  }
}

export function resign(state: PlayState, side: Side): PlayState {
  return state.outcome ? state : { ...state, turnSince: null, outcome: { result: won(opposite(side)), text: `${name(opposite(side))} wins by resignation` } }
}

export function agreeDraw(state: PlayState): PlayState {
  return state.outcome ? state : { ...state, turnSince: null, outcome: { result: '1/2-1/2', text: 'Draw by agreement' } }
}

/** Takes back one move, or two against the computer so that the user is to move again. */
export function takeBack(state: PlayState, now = Date.now()): PlayState {
  let count = 1
  if (state.config.mode === 'computer') {
    count = sideToMove(currentFen(state)) === state.config.userSide ? 2 : 1
  }
  if (state.moves.length < count) return state
  const moves = state.moves.slice(0, -count)
  return { ...state, moves, outcome: null, turnSince: state.config.baseMs && moves.length ? now : null }
}

/** Restores a saved game. Time away from the page is not charged to anyone. */
export function restore(raw: string | null, now = Date.now()): PlayState | null {
  if (!raw) return null
  try {
    const state = JSON.parse(raw) as PlayState
    if (typeof state.id !== 'string' || !Array.isArray(state.moves) || !state.config?.startFen) return null
    let fen = state.config.startFen
    for (const move of state.moves) {
      const replay = playMove(fen, move.uci)
      if (!replay || replay.fen !== move.fen) return null
      fen = replay.fen
    }
    return { ...state, turnSince: state.turnSince === null ? null : now }
  } catch {
    return null
  }
}

export function toTree(state: PlayState, computerName: string): GameTree {
  const { config } = state
  const date = new Date(state.startedAt)
  const pad = (value: number) => String(value).padStart(2, '0')
  const computer = config.mode === 'computer'
  const headers: Record<string, string> = {
    Event: computer ? 'Game against the computer' : 'Two-player game',
    Site: 'FoundyChess',
    Date: `${date.getFullYear()}.${pad(date.getMonth() + 1)}.${pad(date.getDate())}`,
    White: computer ? (config.userSide === 'w' ? 'You' : computerName) : 'White',
    Black: computer ? (config.userSide === 'b' ? 'You' : computerName) : 'Black',
    Result: state.outcome?.result ?? '*',
    TimeControl: config.baseMs ? `${config.baseMs / 1000}+${config.incrementMs / 1000}` : '-',
  }
  if (state.outcome) headers.Termination = state.outcome.text
  let tree = createTree(config.startFen, headers)
  let at = ROOT
  for (const move of state.moves) {
    const added = addMove(tree, at, move.uci)!
    tree = move.clock === null ? added.tree : annotate(added.tree, added.id, { clock: move.clock / 1000 })
    at = added.id
  }
  return tree
}

/** Material difference for the side, shown next to the player's name. */
export function materialLead(state: PlayState, side: Side): number {
  const balance = materialBalance(currentFen(state))
  return side === 'w' ? balance : -balance
}
