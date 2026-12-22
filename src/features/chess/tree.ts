import type { Side } from '@/types'
import { playMove, sideToMove, START_FEN } from './position'

export interface MoveNode {
  id: number
  parent: number | null
  /** The first child is the main continuation, later ones are variations. */
  children: number[]
  san: string
  uci: string
  fen: string
  comment?: string
  nags?: number[]
  /** Remaining clock in seconds, from a [%clk] annotation. */
  clock?: number
  /**
   * Bracketed commands of the source file other than the clock, such as "[%eval 0.3]" or "[%csl Ge4]",
   * kept so that an export loses nothing. An evaluation here is a claim of the file, never our analysis.
   */
  commands?: string[]
}

export interface GameTree {
  headers: Record<string, string>
  nodes: Record<number, MoveNode>
  nextId: number
}

export const ROOT = 0

export function createTree(startFen: string = START_FEN, headers: Record<string, string> = {}): GameTree {
  return {
    headers,
    nodes: { [ROOT]: { id: ROOT, parent: null, children: [], san: '', uci: '', fen: startFen } },
    nextId: 1,
  }
}

export function getNode(tree: GameTree, id: number): MoveNode {
  const node = tree.nodes[id]
  if (!node) throw new Error(`Unknown move node ${id}`)
  return node
}

/** Adds a move below `parentId`, or returns the existing child if it is already there. */
export function addMove(tree: GameTree, parentId: number, move: string): { tree: GameTree; id: number } | null {
  const parent = getNode(tree, parentId)
  const played = playMove(parent.fen, move)
  if (!played) return null
  const existing = parent.children.find((child) => getNode(tree, child).uci === played.uci)
  if (existing !== undefined) return { tree, id: existing }
  const id = tree.nextId
  return {
    id,
    tree: {
      ...tree,
      nextId: id + 1,
      nodes: {
        ...tree.nodes,
        [parentId]: { ...parent, children: [...parent.children, id] },
        [id]: { id, parent: parentId, children: [], san: played.san, uci: played.uci, fen: played.fen },
      },
    },
  }
}

export function annotate(tree: GameTree, id: number, patch: Pick<Partial<MoveNode>, 'comment' | 'nags' | 'clock'>): GameTree {
  return { ...tree, nodes: { ...tree.nodes, [id]: { ...getNode(tree, id), ...patch } } }
}

/** Removes a move and everything after it. */
export function removeFrom(tree: GameTree, id: number): GameTree {
  const node = getNode(tree, id)
  if (node.parent === null) return tree
  const nodes = { ...tree.nodes }
  const parent = getNode(tree, node.parent)
  nodes[parent.id] = { ...parent, children: parent.children.filter((child) => child !== id) }
  const stack = [id]
  while (stack.length) {
    const next = stack.pop()!
    stack.push(...(nodes[next]?.children ?? []))
    delete nodes[next]
  }
  return { ...tree, nodes }
}

/** Makes the variation containing `id` the main line at its branching point. */
export function promote(tree: GameTree, id: number): GameTree {
  let current = getNode(tree, id)
  while (current.parent !== null) {
    const parent = getNode(tree, current.parent)
    if (parent.children[0] !== current.id) {
      const children = [current.id, ...parent.children.filter((child) => child !== current.id)]
      return { ...tree, nodes: { ...tree.nodes, [parent.id]: { ...parent, children } } }
    }
    current = parent
  }
  return tree
}

/** Nodes from the root to `id`, inclusive. */
export function pathTo(tree: GameTree, id: number): MoveNode[] {
  const path: MoveNode[] = []
  let current: MoveNode | undefined = getNode(tree, id)
  while (current) {
    path.push(current)
    current = current.parent === null ? undefined : getNode(tree, current.parent)
  }
  return path.reverse()
}

/** Main line, root included. */
export function mainline(tree: GameTree): MoveNode[] {
  const line = [getNode(tree, ROOT)]
  for (;;) {
    const next = line[line.length - 1]!.children[0]
    if (next === undefined) return line
    line.push(getNode(tree, next))
  }
}

export function isMainline(tree: GameTree, id: number): boolean {
  let current = getNode(tree, id)
  while (current.parent !== null) {
    const parent = getNode(tree, current.parent)
    if (parent.children[0] !== current.id) return false
    current = parent
  }
  return true
}

/** Deepest node reached by following first children, for "jump to end". */
export function lineEnd(tree: GameTree, id: number): number {
  let current = getNode(tree, id)
  while (current.children[0] !== undefined) current = getNode(tree, current.children[0])
  return current.id
}

/** Move number and side that played the move stored in `node`. */
export function moveLabel(tree: GameTree, node: MoveNode): { number: number; side: Side } {
  const before = getNode(tree, node.parent ?? ROOT).fen
  return { number: Number(before.split(' ')[5]) || 1, side: sideToMove(before) }
}
