import type { Side } from '@/types'
import { cx } from '@/utils'
import { PIECES } from './pieces'

/** A Staunton piece on a parchment tile. Decorative, so hidden from assistive technology. */
export function PieceChip({ piece = 'K', side = 'w', size = 'md', glow, className }: { piece?: 'P' | 'N' | 'B' | 'R' | 'Q' | 'K'; side?: Side; size?: 'sm' | 'md' | 'lg'; glow?: boolean; className?: string }) {
  const Piece = PIECES.staunton[`${side}${piece}`]!
  const box = { sm: 'size-8 rounded-[10px]', md: 'size-10 rounded-xl', lg: 'size-14 rounded-2xl' }[size]
  const inner = { sm: 'size-6', md: 'size-8', lg: 'size-11' }[size]
  return (
    <span
      aria-hidden
      className={cx(
        'flex shrink-0 items-center justify-center bg-[#e4d9c3]',
        glow ? 'ring-2 ring-accent' : 'ring-1 ring-line-strong',
        box,
        className,
      )}
    >
      <span className={cx('block', inner)}>
        <Piece />
      </span>
    </span>
  )
}
