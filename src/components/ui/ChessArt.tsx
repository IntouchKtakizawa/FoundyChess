import { useId, type JSX } from 'react'
import { FOUNDRY } from '@/components/board/pieces'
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

/* ---- Isometric scenes -------------------------------------------------------------------------
 * Original artwork built from the Foundry piece castings on a tilted board slab, lit by ember. Each
 * scene is decorative (aria-hidden) and takes its colours from the theme tokens.
 */

type Pt = readonly [number, number]

function iso(cx: number, cy: number, size: number) {
  return (x: number, y: number): Pt => [cx + (x - y) * size * 0.866, cy + (x + y) * size * 0.5]
}
const poly = (pts: Pt[]) => pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ')

/** A slab of `n` by `n` squares seen from above at an angle, with a visible edge. */
function Slab({ cx, cy, size, n, lit, id }: { cx: number; cy: number; size: number; n: number; lit: number[]; id: string }) {
  const p = iso(cx, cy, size)
  const t = size * 0.42
  const down = ([x, y]: Pt): Pt => [x, y + t]
  const cells: JSX.Element[] = []
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const i = y * n + x
      const dark = (x + y) % 2 === 1
      cells.push(<polygon key={i} points={poly([p(x, y), p(x + 1, y), p(x + 1, y + 1), p(x, y + 1)])} fill={lit.includes(i) ? `url(#${id}-lit)` : dark ? 'var(--raised)' : 'var(--line)'} />)
    }
  return (
    <g>
      <polygon points={poly([p(0, n), p(n, n), down(p(n, n)), down(p(0, n))])} fill="var(--well)" />
      <polygon points={poly([p(n, 0), p(n, n), down(p(n, n)), down(p(n, 0))])} fill="color-mix(in srgb, var(--well) 70%, black)" />
      <polygon points={poly([p(0, n), p(n, n), p(n, n), p(0, n)])} />
      {cells}
      <polyline points={poly([p(0, n), p(n, n), p(n, 0)])} fill="none" stroke="var(--accent)" strokeOpacity="0.55" strokeWidth="1" />
    </g>
  )
}

function Glyph({ type, x, y, scale, fill, stroke = 'rgb(0 0 0 / 0.55)' }: { type: string; x: number; y: number; scale: number; fill: string; stroke?: string }) {
  return (
    <g transform={`translate(${x - 22.5 * scale} ${y - 38 * scale}) scale(${scale})`} fill={fill} stroke={stroke} strokeWidth="1.4" strokeLinejoin="round">
      {FOUNDRY[type]}
      <rect x="10" y="34" width="25" height="5.5" rx="1.4" />
    </g>
  )
}

function Defs({ id }: { id: string }) {
  return (
    <defs>
      <linearGradient id={`${id}-ember`} x1="0" x2="0" y1="0" y2="1">
        <stop offset="0" stopColor="#ffc27a" />
        <stop offset="0.55" stopColor="#ff8c32" />
        <stop offset="1" stopColor="#c85b12" />
      </linearGradient>
      <linearGradient id={`${id}-lit`} x1="0" x2="1" y1="0" y2="1">
        <stop offset="0" stopColor="#ffad59" stopOpacity="0.9" />
        <stop offset="1" stopColor="#c85b12" stopOpacity="0.8" />
      </linearGradient>
      <radialGradient id={`${id}-glow`}>
        <stop offset="0" stopColor="#ff8c32" stopOpacity="0.55" />
        <stop offset="1" stopColor="#ff8c32" stopOpacity="0" />
      </radialGradient>
    </defs>
  )
}

export type ArtKind = 'games' | 'analysis' | 'training' | 'puzzles' | 'openings' | 'reports' | 'import'

const SCENES: Record<ArtKind, { piece: string; lit: number[] }> = {
  games: { piece: 'P', lit: [5, 10] },
  analysis: { piece: 'N', lit: [6, 3] },
  training: { piece: 'R', lit: [5, 12] },
  puzzles: { piece: 'N', lit: [9, 2] },
  openings: { piece: 'B', lit: [4, 11] },
  reports: { piece: 'Q', lit: [0, 15] },
  import: { piece: 'K', lit: [6, 9] },
}

/** A small illustration for an empty state: one ember-lit piece standing on a tilted board. */
export function EmptyArt({ kind, className }: { kind: ArtKind; className?: string }) {
  const id = useId().replace(/:/g, '')
  const scene = SCENES[kind]
  const p = iso(100, 40, 22)
  const [sx, sy] = p(2, 2)
  return (
    <svg aria-hidden viewBox="0 0 200 130" className={cx('block h-28 w-auto', className)}>
      <Defs id={id} />
      <ellipse cx={sx} cy={sy} rx="62" ry="30" fill={`url(#${id}-glow)`} />
      <Slab cx={100} cy={40} size={22} n={4} lit={scene.lit} id={id} />
      <ellipse cx={sx} cy={sy + 2} rx="16" ry="7" fill="rgb(0 0 0 / 0.35)" />
      <Glyph type={scene.piece} x={sx} y={sy + 6} scale={1.7} fill={`url(#${id}-ember)`} />
      {kind === 'analysis' && (
        <g fill="none" stroke="var(--great)" strokeWidth="3" strokeLinecap="round">
          <circle cx="150" cy="42" r="14" fill="color-mix(in srgb, var(--great) 12%, transparent)" />
          <path d="m160 53 12 12" />
        </g>
      )}
      {kind === 'reports' && (
        <g fill="var(--accent-hover)" opacity="0.9">
          <rect x="146" y="58" width="8" height="18" rx="2" />
          <rect x="158" y="46" width="8" height="30" rx="2" />
          <rect x="170" y="32" width="8" height="44" rx="2" />
        </g>
      )}
      {(kind === 'training' || kind === 'puzzles' || kind === 'games' || kind === 'openings' || kind === 'import') && (
        <g fill="var(--accent-hover)">
          <path d="m34 34 3 7 7 3-7 3-3 7-3-7-7-3 7-3z" opacity="0.9" />
          <path d="m168 28 2 5 5 2-5 2-2 5-2-5-5-2 5-2z" opacity="0.7" />
          <circle cx="54" cy="84" r="2" opacity="0.6" />
        </g>
      )}
    </svg>
  )
}

/** The large scene for the home banner: a king commanding a knight and a rook on the tilted board. */
export function HeroScene({ className }: { className?: string }) {
  const id = useId().replace(/:/g, '')
  const p = iso(150, 46, 30)
  const at = (x: number, y: number) => p(x, y)
  const [kx, ky] = at(2.6, 1.7)
  const [nx, ny] = at(1.2, 3.1)
  const [rx, ry] = at(3.2, 3.4)
  return (
    <svg aria-hidden viewBox="0 0 300 190" className={cx('block h-44 w-auto sm:h-52', className)}>
      <Defs id={id} />
      <ellipse cx="150" cy="100" rx="130" ry="55" fill={`url(#${id}-glow)`} />
      <Slab cx={150} cy={46} size={30} n={5} lit={[7, 13, 18, 21]} id={id} />
      <g>
        <ellipse cx={kx} cy={ky + 3} rx="22" ry="9" fill="rgb(0 0 0 / 0.38)" />
        <Glyph type="K" x={kx} y={ky + 8} scale={2.5} fill={`url(#${id}-ember)`} />
        <ellipse cx={nx} cy={ny + 3} rx="17" ry="7" fill="rgb(0 0 0 / 0.38)" />
        <Glyph type="N" x={nx} y={ny + 8} scale={1.9} fill="#f3ede4" stroke="rgb(30 22 14 / 0.7)" />
        <ellipse cx={rx} cy={ry + 3} rx="16" ry="7" fill="rgb(0 0 0 / 0.38)" />
        <Glyph type="R" x={rx} y={ry + 8} scale={1.8} fill="#2b2622" stroke="rgb(255 173 89 / 0.6)" />
      </g>
      <g fill="var(--accent-hover)">
        <path d="m36 30 3.500 8 8 3.500-8 3.500-3.500 8-3.500-8-8-3.500 8-3.500z" opacity="0.85" />
        <path d="m262 46 2.500 5.500 5.500 2.500-5.500 2.500-2.500 5.500-2.500-5.500-5.500-2.500 5.500-2.500z" opacity="0.7" />
        <circle cx="70" cy="150" r="2.200" opacity="0.6" />
        <circle cx="240" cy="140" r="1.800" opacity="0.5" />
      </g>
    </svg>
  )
}
