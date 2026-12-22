import { playMove, sideToMove } from '@/features/chess/position'
import { addMove, getNode, pathTo, removeFrom, type GameTree, type MoveNode } from '@/features/chess/tree'
import type { Side } from '@/types'

export interface LineStep {
  uci: string
  san: string
  /** Position after the move. */
  fen: string
  /** Move number to print before the move, or an empty string. */
  prefix: string
}

/** The moves of an engine line with the position after each one, up to the first that is not legal. */
export function lineSteps(fen: string, moves: readonly string[], limit = moves.length): LineStep[] {
  const out: LineStep[] = []
  let current = fen
  for (const move of moves.slice(0, limit)) {
    const made = playMove(current, move)
    if (!made) break
    const number = Number(current.split(' ')[5]) || 1
    out.push({ uci: made.uci, san: made.san, fen: made.fen, prefix: sideToMove(current) === 'w' ? `${number}.` : out.length ? '' : `${number}…` })
    current = made.fen
  }
  return out
}

/** Adds moves one after the other below `from`. Moves that are there already are followed, not repeated. */
export function addLine(tree: GameTree, from: number, moves: readonly string[]): { tree: GameTree; ids: number[] } {
  const ids: number[] = []
  let at = from
  for (const move of moves) {
    const added = addMove(tree, at, move)
    if (!added) break
    ;({ tree, id: at } = added)
    ids.push(at)
  }
  return { tree, ids }
}

/** Deletes a move with everything after it and says where the board should be then. */
export function removeAt(tree: GameTree, current: number, id: number): { tree: GameTree; current: number } | null {
  const node = tree.nodes[id]
  if (!node || node.parent === null) return null
  const inside = pathTo(tree, current).some((entry) => entry.id === id)
  return { tree: removeFrom(tree, id), current: inside ? node.parent : current }
}

/**
 * Seconds spent on each move, by node: the drop of the player's own clock plus the increment.
 * A move is left out when it cannot be known: a clock is missing, the time control is not a plain
 * base and increment, or time was added. Sites do not agree on whether the first move gets the
 * increment, so in games with one the first move of each side is left out too. So it is in a game
 * that begins from a later position, where nobody recorded the clocks at that point.
 */
export function moveTimes(line: readonly MoveNode[], timeControl: string | undefined): Map<number, number> {
  const out = new Map<number, number>()
  const match = /^(\d+)(?:\+(\d+))?$/.exec(timeControl ?? '')
  if (!match) return out
  const base = Number(match[1])
  const increment = Number(match[2] ?? 0)
  const fromStart = line[0]?.fen.split(' ')[5] === '1'
  const previous: Record<Side, number | undefined> = increment || !fromStart ? { w: undefined, b: undefined } : { w: base, b: base }
  for (let index = 1; index < line.length; index += 1) {
    const { id, clock } = line[index]!
    const side = sideToMove(line[index - 1]!.fen)
    const before = previous[side]
    if (clock !== undefined && before !== undefined && before - clock + increment >= 0) out.set(id, before - clock + increment)
    previous[side] = clock
  }
  return out
}

/** "4s", "0.6s", "1:12". */
export function formatSpent(seconds: number): string {
  if (seconds < 10) return `${Math.round(seconds * 10) / 10}s`
  const whole = Math.round(seconds)
  return whole < 60 ? `${whole}s` : `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`
}

/** The closest move of the main line at or before `id`. */
export function branchPoint(tree: GameTree, id: number): number {
  let result = id
  for (const node of pathTo(tree, id)) {
    if (node.parent !== null && getNode(tree, node.parent).children[0] !== node.id) return result
    result = node.id
  }
  return result
}
