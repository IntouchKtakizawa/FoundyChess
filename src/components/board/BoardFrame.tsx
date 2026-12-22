import type { ReactNode } from 'react'
import { cx } from '@/utils'

/**
 * A quiet hairline edge and one soft shadow, so the squares stay the focus. The square box is what
 * all overlays (badges, cursor, promotion picker) are measured against.
 */
export function BoardFrame({ children, className, bare }: { children: ReactNode; className?: string; bare?: boolean }) {
  return (
    <div
      className={cx('relative aspect-square w-full select-none', !bare && 'rounded-md shadow-[0_0_0_1px_var(--line-strong),0_12px_28px_-18px_rgb(0_0_0/0.6)]', className)}
      style={{ containerType: 'inline-size' }}
    >
      {children}
    </div>
  )
}
