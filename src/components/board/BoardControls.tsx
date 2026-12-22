import { ChevronFirst, ChevronLast, ChevronLeft, ChevronRight, FlipVertical2, Redo2, Undo2 } from 'lucide-react'
import { IconButton } from '@/components/ui'
import type { GameTreeState } from '@/hooks/useGameTree'

/** A docked control bar: stepping on the left, history and extras on the right. Wraps into two rows on narrow screens. */
export function BoardControls({ game, onFlip, children }: { game: GameTreeState; onFlip: () => void; children?: React.ReactNode }) {
  const atStart = game.node.parent === null
  const atEnd = game.node.children.length === 0
  return (
    <div className="panel-well flex flex-wrap items-center justify-center gap-1 px-1 py-0.5 sm:justify-between">
      <div className="flex">
        <IconButton label="First position" icon={ChevronFirst} disabled={atStart} onClick={game.toStart} />
        <IconButton label="Previous move" icon={ChevronLeft} disabled={atStart} onClick={game.back} />
        <IconButton label="Next move" icon={ChevronRight} disabled={atEnd} onClick={game.forward} />
        <IconButton label="Last position" icon={ChevronLast} disabled={atEnd} onClick={game.toEnd} />
      </div>
      <div className="flex flex-wrap justify-center">
        <IconButton label="Undo" icon={Undo2} disabled={!game.canUndo} onClick={game.undo} />
        <IconButton label="Redo" icon={Redo2} disabled={!game.canRedo} onClick={game.redo} />
        <IconButton label="Flip board" icon={FlipVertical2} onClick={onFlip} />
        {children}
      </div>
    </div>
  )
}
