import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router'
import { BoardControls } from '@/components/board/BoardControls'
import { ChessBoard } from '@/components/board/ChessBoard'
import { parsePgn } from '@/features/chess/pgn'
import { START_FEN } from '@/features/chess/position'
import { createTree, lineEnd, ROOT } from '@/features/chess/tree'
import { useBook } from '@/hooks/useBook'
import { useGameTree } from '@/hooks/useGameTree'
import type { Side, StoredGame, StoredReview } from '@/types'

/** The latest game, or an open board that names the opening as moves are made. */
export function HeroBoard({ game, review }: { game?: StoredGame; review?: StoredReview }) {
  const [initial] = useState(() => {
    if (!game) return createTree(START_FEN)
    try {
      return parsePgn(game.pgn)
    } catch {
      return createTree(START_FEN)
    }
  })
  const state = useGameTree(initial)
  const { go } = state
  const { book } = useBook()
  const [orientation, setOrientation] = useState<Side>(game?.userSide ?? 'w')
  useEffect(() => {
    if (game) go(lineEnd(initial, ROOT))
  }, [game, go, initial])
  const name = useMemo(() => book?.classify(state.fens) ?? null, [book, state.fens])
  const { node } = state
  return (
    <div data-testid="hero-board">
      <ChessBoard
        fen={node.fen}
        orientation={orientation}
        movable="both"
        onMove={state.play}
        lastMove={node.uci ? { from: node.uci.slice(0, 2), to: node.uci.slice(2, 4) } : null}
        label="Board preview"
      />
      <BoardControls game={state} onFlip={() => setOrientation((side) => (side === 'w' ? 'b' : 'w'))} />
      <div className="mt-2 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 text-sm">
        <p className="min-w-0 text-muted" aria-live="polite">
          {game ? (
            <>
              <span className="font-medium text-text">
                {game.white} vs {game.black}
              </span>
              {name && `, ${name.name}`}
            </>
          ) : (
            (name?.name ?? 'Make a move to see the opening name')
          )}
        </p>
        <Link to={game ? `/analysis?game=${encodeURIComponent(game.id)}` : `/analysis?fen=${encodeURIComponent(node.fen)}`} className="py-1 font-medium text-accent-text underline underline-offset-4">
          {game ? (review ? 'Open the review' : 'Review this game') : 'Analyze this position'}
        </Link>
      </div>
    </div>
  )
}
