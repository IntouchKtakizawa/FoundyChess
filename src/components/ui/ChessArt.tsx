import { cx } from '@/utils'

/**
 * Original decorative artwork: a strip of board squares with a few orange ones, and a rook-and-knight
 * silhouette pair. Purely decorative, so it is hidden from assistive technology.
 */
export function BoardStrip({ className, cols = 12, rows = 3 }: { className?: string; cols?: number; rows?: number }) {
  const lit = new Set([2, 9, 15, 22, 28, 33])
  return (
    <svg aria-hidden viewBox={`0 0 ${cols} ${rows}`} preserveAspectRatio="xMidYMid slice" className={cx('block', className)}>
      {Array.from({ length: cols * rows }, (_, i) => {
        const x = i % cols
        const y = Math.floor(i / cols)
        const dark = (x + y) % 2 === 1
        return <rect key={i} x={x} y={y} width="1" height="1" fill={lit.has(i) ? 'var(--accent)' : dark ? 'var(--raised)' : 'transparent'} opacity={lit.has(i) ? 0.85 : 1} />
      })}
    </svg>
  )
}

/** A knight and a rook drawn from simple shapes. */
export function PieceDuo({ className }: { className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 120 90" className={cx('block', className)}>
      <g fill="var(--accent)">
        <path d="M18 80h40l-3-14c8-6 11-14 9-26-1-8-7-14-14-19l3-9-12 5c-10 3-18 12-19 22l9 4c3-4 7-6 11-6-6 8-10 16-8 28z" />
        <rect x="14" y="80" width="48" height="8" rx="3" fill="var(--accent-deep)" />
        <path d="M80 80h28V42l-4-4v-12h-6v7h-5v-7h-4v7h-5v-7h-6v12l-4 4z" fill="var(--accent-hover)" />
        <rect x="76" y="80" width="36" height="8" rx="3" fill="var(--accent-deep)" />
      </g>
      <circle cx="38" cy="30" r="2.2" fill="var(--bg)" />
    </svg>
  )
}
