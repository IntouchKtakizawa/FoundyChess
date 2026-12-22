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
        'flex shrink-0 items-center justify-center bg-[linear-gradient(180deg,#eadfc9,#c9b48e)] shadow-[inset_0_1px_0_rgb(255_255_255/0.5),0_2px_0_rgb(0_0_0/0.4)] transition-shadow',
        glow ? 'ring-2 ring-accent shadow-[0_0_14px_-2px_var(--accent)]' : 'ring-1 ring-line-strong',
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
