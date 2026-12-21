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
  /** The side to move glows. */
  active?: boolean
  sub?: ReactNode
  children?: ReactNode
  className?: string
}) {
  return (
    <div className={cx('flex min-h-12 items-center gap-3 px-0.5', className)} data-side={side}>
      <PieceChip side={side} glow={active} />
      <div className="min-w-0 flex-1 leading-tight">
        <p className="flex items-baseline gap-2">
          <span className="truncate text-[0.9375rem] font-semibold">{name}</span>
          {rating ? <span className="font-mono text-[0.75rem] text-muted">{rating}</span> : null}
        </p>
        {sub && <p className="mt-0.5 text-[0.75rem] text-muted">{sub}</p>}
      </div>
      {children}
    </div>
  )
}
