import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { BoardControls } from '@/components/board/BoardControls'
import { ChessBoard } from '@/components/board/ChessBoard'
import { START_FEN } from '@/features/chess/position'
import { createTree } from '@/features/chess/tree'
import { useBook } from '@/hooks/useBook'
import { useGameTree } from '@/hooks/useGameTree'
import type { Side } from '@/types'

/** An open board that names the opening as moves are made. Nothing on it is saved. */
export function HeroBoard() {
  const [initial] = useState(() => createTree(START_FEN))
  const state = useGameTree(initial)
  const { node, fens } = state
  const { book } = useBook()
  const [orientation, setOrientation] = useState<Side>('w')
  const name = useMemo(() => book?.classify(fens) ?? null, [book, fens])
  return (
    <div data-testid="hero-board">
      <ChessBoard
        fen={node.fen}
        orientation={orientation}
        movable="both"
        onMove={state.play}
        lastMove={node.uci ? { from: node.uci.slice(0, 2), to: node.uci.slice(2, 4) } : null}
        label="Practice board"
      />
      <BoardControls game={state} onFlip={() => setOrientation((side) => (side === 'w' ? 'b' : 'w'))} />
      <div className="mt-1.5 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-sm">
        <p className="min-w-0 text-muted" aria-live="polite">
          {name?.name ?? 'Make a move to see the opening name'}
        </p>
        <Link to={`/analysis?fen=${encodeURIComponent(node.fen)}`} className="inline-flex items-center font-medium text-accent-text underline underline-offset-4 pointer-coarse:min-h-[44px]">
          Analyse this position
        </Link>
      </div>
    </div>
  )
}
