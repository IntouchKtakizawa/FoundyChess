import { pieceUrl } from '@/components/board/pieces'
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

/* ---- Board scenes -----------------------------------------------------------------------------
 * Flat board squares with pieces from the Signature set. Decorative (aria-hidden); the squares take
 * their colours from the theme tokens.
 */

/** A small board, `cols` by `rows` squares of 30 units, with pieces given as [code, column, row]. */
function Scene({ cols, rows, pieces, className }: { cols: number; rows: number; pieces: readonly (readonly [string, number, number])[]; className?: string }) {
  return (
    <svg aria-hidden viewBox={`0 0 ${cols * 30} ${rows * 30}`} className={cx('block w-auto', className)}>
      {Array.from({ length: cols * rows }, (_, i) => {
        const x = i % cols
        const y = Math.floor(i / cols)
        return <rect key={i} x={x * 30} y={y * 30} width="30" height="30" fill={(x + y) % 2 ? 'var(--line)' : 'var(--raised)'} />
      })}
      {pieces.map(([piece, x, y]) => (
        <image key={`${piece}-${x}-${y}`} href={pieceUrl('signature', piece)} x={x * 30} y={y * 30} width="30" height="30" />
      ))}
    </svg>
  )
}

export type ArtKind = 'games' | 'analysis' | 'training' | 'puzzles' | 'openings' | 'reports' | 'import'

const SCENES: Record<ArtKind, string> = { games: 'P', analysis: 'N', training: 'R', puzzles: 'N', openings: 'B', reports: 'Q', import: 'K' }

/** A small illustration for an empty state: one piece on a corner of a board. */
export function EmptyArt({ kind, className }: { kind: ArtKind; className?: string }) {
  return <Scene cols={3} rows={3} pieces={[[`w${SCENES[kind]}`, 1, 1]]} className={cx('rounded-lg', className ?? 'h-24')} />
}

