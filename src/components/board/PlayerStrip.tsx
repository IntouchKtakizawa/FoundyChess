import type { ReactNode } from 'react'
import type { CapturedType } from '@/features/chess/material'
import type { Side } from '@/types'
import { cx } from '@/utils'
import { PieceChip } from './PieceChip'
import { PIECE_NAMES, PIECES } from './pieces'

/** Small pieces on a mid-tone tile, so that both colours stay readable in either theme. */
function Material({ side, captured, advantage }: { side: Side; captured: readonly CapturedType[]; advantage: number }) {
  const colour = side === 'w' ? 'b' : 'w'
  const names = (['p', 'n', 'b', 'r', 'q'] as const).flatMap((type) => {
    const count = captured.filter((piece) => piece === type).length
    return count ? [`${count} ${PIECE_NAMES[type]}${count > 1 ? 's' : ''}`] : []
  })
  const text = [names.length ? `Captured: ${names.join(', ')}.` : '', advantage > 0 ? `Ahead by ${advantage} in material.` : ''].filter(Boolean).join(' ')
  return (
    <span className="flex min-w-0 items-center gap-1.5" title={text} data-testid="material">
      <span className="sr-only">{text}</span>
      {captured.length > 0 && (
        <span aria-hidden className="flex min-w-0 items-center overflow-hidden rounded bg-[#8b93a1]/55 px-0.5">
          {captured.map((type, index) => {
            const Piece = PIECES.staunton[`${colour}${type.toUpperCase()}`]!
            return (
              <span key={index} className={cx('block size-4 shrink-0', index > 0 && (captured[index - 1] === type ? '-ml-2' : '-ml-0.5'))}>
                <Piece />
              </span>
            )
          })}
        </span>
      )}
      {advantage > 0 && (
        <span aria-hidden className="shrink-0 font-mono font-semibold">
          +{advantage}
        </span>
      )}
    </span>
  )
}

/** One player above or below the board: king chip, name, optional rating, and whatever the page can truthfully add (result, clock). */
export function PlayerStrip({
  name,
  side,
  rating,
  active,
  sub,
  captured = [],
  advantage = 0,
  children,
  className,
}: {
  name: string
  side: Side
  rating?: number
  /** Mark the side to move visually and for screen readers. */
  active?: boolean
  sub?: ReactNode
  /** Pieces this player has taken. */
  captured?: readonly CapturedType[]
  /** Pawns of material this player is ahead by. */
  advantage?: number
  children?: ReactNode
  className?: string
}) {
  const hasMaterial = captured.length > 0 || advantage > 0
  return (
    <div className={cx('flex min-h-12 items-center gap-2.5 px-0.5', className)} data-side={side}>
      <PieceChip side={side} size="sm" />
      <div className="min-w-0 flex-1 leading-tight">
        <p className="flex items-center gap-2">
          <span className="truncate text-[0.9375rem] font-semibold">{name}</span>
          {active && <span className="size-2 shrink-0 rounded-full bg-accent" title="To move"><span className="sr-only"> to move</span></span>}
          {rating ? <span className="font-mono text-[0.75rem] text-muted">{rating}</span> : null}
        </p>
        {(sub || hasMaterial) && (
          <div className="mt-0.5 flex h-[1.125rem] min-w-0 items-center gap-2 text-[0.75rem] text-muted">
            {sub && <p>{sub}</p>}
            {hasMaterial && <Material side={side} captured={captured} advantage={advantage} />}
          </div>
        )}
      </div>
      {children}
    </div>
  )
}
