import type { ReactNode } from 'react'
import { cx } from '@/utils'

const FRAME_BG = 'linear-gradient(145deg, #4a3829 0%, #2a1f17 38%, #17110d 100%)'
const FRAME_SHADOW = [
  'inset 0 1px 0 rgb(255 205 150 / 0.28)',
  'inset 0 0 0 1px rgb(0 0 0 / 0.55)',
  'inset 0 -3px 0 rgb(0 0 0 / 0.4)',
  '0 2px 0 rgb(0 0 0 / 0.5)',
  '0 26px 40px -22px rgb(0 0 0 / 0.7)',
  '0 0 56px -22px rgb(255 140 50 / 0.4)',
].join(', ')
const INLAY = '0 0 0 1px rgb(0 0 0 / 0.75), 0 0 0 2px rgb(255 173 89 / 0.3), 0 3px 8px 2px rgb(0 0 0 / 0.45)'

/**
 * The board as a physical object: a cast frame with a lit top edge, a thin ember inlay and four rivets.
 * The inner box is the square that all overlays (badges, cursor, promotion picker) are measured against,
 * so the frame padding sits outside of it.
 */
export function BoardFrame({ children, className, bare }: { children: ReactNode; className?: string; bare?: boolean }) {
  if (bare) {
    return (
      <div className={cx('relative aspect-square w-full select-none', className)} style={{ containerType: 'inline-size' }}>
        {children}
      </div>
    )
  }
  return (
    <div className={cx('relative w-full rounded-[14px] p-2 select-none sm:p-3', className)} style={{ background: FRAME_BG, boxShadow: FRAME_SHADOW }}>
      {['left-1 top-1', 'right-1 top-1', 'left-1 bottom-1', 'right-1 bottom-1'].map((place) => (
        <span key={place} aria-hidden className={cx('absolute size-1 rounded-full bg-[radial-gradient(circle_at_35%_30%,#a08468,#2a1f17)] sm:size-1.5', place)} />
      ))}
      <div className="relative aspect-square w-full rounded-[5px]" style={{ containerType: 'inline-size', boxShadow: INLAY }}>
        {children}
      </div>
    </div>
  )
}
