import { useCallback, useMemo, useReducer } from 'react'
import { addMove, createTree, getNode, lineEnd, pathTo, promote, removeFrom, ROOT, type GameTree } from '@/features/chess/tree'

interface Snapshot {
  tree: GameTree
  current: number
}
interface State extends Snapshot {
  past: Snapshot[]
  future: Snapshot[]
}
type Action =
  | { type: 'load'; tree: GameTree; at?: number }
  | { type: 'go'; id: number }
  | { type: 'edit'; tree: GameTree; current: number }
  | { type: 'undo' }
  | { type: 'redo' }

const HISTORY = 200

function reducer(state: State, action: Action): State {
  switch (action.type) {
    case 'load':
      return { tree: action.tree, current: action.at ?? ROOT, past: [], future: [] }
    case 'go':
      return state.tree.nodes[action.id] ? { ...state, current: action.id } : state
    case 'edit':
      return {
        tree: action.tree,
        current: action.current,
        past: [...state.past.slice(-HISTORY), { tree: state.tree, current: state.current }],
        future: [],
      }
    case 'undo': {
      const previous = state.past.at(-1)
      if (!previous) return state
      return { ...previous, past: state.past.slice(0, -1), future: [{ tree: state.tree, current: state.current }, ...state.future] }
    }
    case 'redo': {
      const [next, ...rest] = state.future
      if (!next) return state
      return { ...next, past: [...state.past, { tree: state.tree, current: state.current }], future: rest }
    }
  }
}

/** Board state for analysis: a move tree, a cursor in it, and undo history for edits. */
export function useGameTree(initial?: GameTree) {
  const [state, dispatch] = useReducer(reducer, initial, (tree): State => ({ tree: tree ?? createTree(), current: ROOT, past: [], future: [] }))
  const { tree, current } = state
  const node = getNode(tree, current)
  const path = useMemo(() => pathTo(tree, current), [current, tree])

  const play = useCallback(
    (move: string): boolean => {
      const added = addMove(tree, current, move)
      if (!added) return false
      if (added.tree === tree) dispatch({ type: 'go', id: added.id })
      else dispatch({ type: 'edit', tree: added.tree, current: added.id })
      return true
    },
    [current, tree],
  )

  return {
    tree,
    current,
    node,
    path,
    fens: useMemo(() => path.map((entry) => entry.fen), [path]),
    play,
    load: useCallback((next: GameTree, at?: number) => dispatch({ type: 'load', tree: next, at }), []),
    go: useCallback((id: number) => dispatch({ type: 'go', id }), []),
    back: () => node.parent !== null && dispatch({ type: 'go', id: node.parent }),
    forward: () => node.children[0] !== undefined && dispatch({ type: 'go', id: node.children[0] }),
    toStart: () => dispatch({ type: 'go', id: ROOT }),
    toEnd: () => dispatch({ type: 'go', id: lineEnd(tree, current) }),
    remove: (id: number) => {
      const parent = getNode(tree, id).parent
      if (parent !== null) dispatch({ type: 'edit', tree: removeFrom(tree, id), current: parent })
    },
    promote: (id: number) => dispatch({ type: 'edit', tree: promote(tree, id), current }),
    undo: () => dispatch({ type: 'undo' }),
    redo: () => dispatch({ type: 'redo' }),
    canUndo: state.past.length > 0,
    canRedo: state.future.length > 0,
  }
}

export type GameTreeState = ReturnType<typeof useGameTree>
