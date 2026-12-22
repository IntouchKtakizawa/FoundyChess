import { ChevronFirst, ChevronLast, ChevronLeft, ChevronRight, FlipVertical2, Redo2, Undo2 } from 'lucide-react'
import { IconButton } from '@/components/ui'
import type { GameTreeState } from '@/hooks/useGameTree'

/** A docked control bar: stepping on the left, history and extras on the right. */
export function BoardControls({ game, onFlip, children, shortcuts = false }: { shortcuts?: boolean; game: GameTreeState; onFlip: () => void; children?: React.ReactNode }) {
  const atStart = game.node.parent === null
  const atEnd = game.node.children.length === 0
  return (
    <div className="board-dock">
      <div className="board-controls" role="group" aria-label="Board controls">
        <div className="flex">
          <IconButton label="First position" aria-keyshortcuts={shortcuts ? 'ArrowUp' : undefined} icon={ChevronFirst} disabled={atStart} onClick={game.toStart} />
          <IconButton label="Previous move" aria-keyshortcuts={shortcuts ? 'ArrowLeft' : undefined} icon={ChevronLeft} disabled={atStart} onClick={game.back} />
          <IconButton label="Next move" aria-keyshortcuts={shortcuts ? 'ArrowRight' : undefined} icon={ChevronRight} disabled={atEnd} onClick={game.forward} />
          <IconButton label="Last position" aria-keyshortcuts={shortcuts ? 'ArrowDown' : undefined} icon={ChevronLast} disabled={atEnd} onClick={game.toEnd} />
        </div>
        <div className="flex">
          <IconButton label="Undo" icon={Undo2} disabled={!game.canUndo} onClick={game.undo} />
          <IconButton label="Redo" icon={Redo2} disabled={!game.canRedo} onClick={game.redo} />
          <IconButton label="Flip board" aria-keyshortcuts={shortcuts ? 'f' : undefined} icon={FlipVertical2} onClick={onFlip} />
          {children}
        </div>
      </div>
    </div>
  )
}
