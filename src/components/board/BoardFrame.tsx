import type { ReactNode } from 'react'
import { cx } from '@/utils'

/** Keep the playable square, overlays and promotion picker in the same coordinate system. */
export function BoardFrame({ children, className, bare }: { children: ReactNode; className?: string; bare?: boolean }) {
  const square = (
    <div className={cx('relative aspect-square w-full select-none', bare && className)} style={{ containerType: 'inline-size' }}>
      {children}
    </div>
  )
  return bare ? square : <div className={cx('board-frame', className)}>{square}</div>
}
