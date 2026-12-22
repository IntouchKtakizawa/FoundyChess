import { pieceUrl } from '@/components/board/pieces'
import { cx } from '@/utils'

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

