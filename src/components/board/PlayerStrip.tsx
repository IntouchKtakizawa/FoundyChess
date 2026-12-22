import type { ReactNode } from 'react'
import type { Side } from '@/types'
import { cx } from '@/utils'
import { PieceChip } from './PieceChip'

/** One player above or below the board: king chip, name, optional rating, and whatever the page can truthfully add (result, clock). */
export function PlayerStrip({
  name,
  side,
  rating,
  active,
  sub,
  children,
  className,
}: {
  name: string
  side: Side
  rating?: number
  /** Mark the side to move visually and for screen readers. */
  active?: boolean
  sub?: ReactNode
  children?: ReactNode
  className?: string
}) {
  return (
    <div className={cx('flex min-h-12 items-center gap-2.5 px-0.5', className)} data-side={side}>
      <PieceChip side={side} size="sm" />
      <div className="min-w-0 flex-1 leading-tight">
        <p className="flex items-center gap-2">
          <span className="truncate text-[0.9375rem] font-semibold">{name}</span>
          {active && <span className="size-2 shrink-0 rounded-full bg-accent" title="To move"><span className="sr-only"> to move</span></span>}
          {rating ? <span className="font-mono text-[0.75rem] text-muted">{rating}</span> : null}
        </p>
        {sub && <p className="mt-0.5 text-[0.75rem] text-muted">{sub}</p>}
      </div>
      {children}
    </div>
  )
}
