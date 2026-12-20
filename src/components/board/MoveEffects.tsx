import type { CSSProperties } from 'react'
import { ClassIcon, ICON_FILL } from '@/components/analysis/ClassIcon'
import { ShibaHead } from '@/components/analysis/doge'
import type { DisplayKind } from '@/features/analysis/display'

// Every effect element starts and ends invisible, so a skipped animation leaves nothing behind.

const vars = (values: Record<string, string | number>) => values as CSSProperties

const SPARKS = [
  [-0.55, -0.5],
  [0.5, -0.6],
  [0.65, 0.15],
  [-0.1, -0.8],
  [-0.7, 0.2],
]

/** Short feedback on the destination square for everything except brilliant moves. */
export function SquareEffect({ kind, style, delay }: { kind: DisplayKind; style: CSSProperties; delay: number }) {
  if (kind === 'brilliant' || kind === 'good') return null
  const color = ICON_FILL[kind]
  return (
    <div aria-hidden data-effect={kind} className="pointer-events-none absolute size-[12.5%]" style={{ ...style, ...vars({ '--fx': color, '--fx-delay': `${delay}ms` }) }}>
      {kind === 'great' && (
        <>
          <span className="fx fx-ripple" />
          <span className="fx fx-ripple" style={vars({ '--fx-delay': `${delay + 160}ms` })} />
        </>
      )}
      {kind === 'best' &&
        SPARKS.map(([x, y], i) => <span key={i} className="fx fx-spark" style={vars({ '--dx': `${x! * 400}%`, '--dy': `${y! * 400}%` })} />)}
      {(kind === 'excellent' || kind === 'inaccuracy') && <span className="fx fx-pulse" />}
      {kind === 'mistake' && <span className="fx fx-flash" />}
      {kind === 'blunder' && <span className="fx fx-shake" />}
      {kind === 'missed' && <span className="fx fx-fade" />}
      {kind === 'book' && <ClassIcon kind="book" size="60%" className="fx fx-book" />}
    </div>
  )
}

export const BURST_MS = 1400

const HEADS = Array.from({ length: 7 }, (_, i) => {
  const angle = (i / 7) * Math.PI * 2 - Math.PI / 2 + 0.25
  const reach = 1.35 + (i % 3) * 0.35
  return { dx: Math.cos(angle) * reach, dy: Math.sin(angle) * reach, turn: (i % 2 ? 1 : -1) * (18 + i * 4), size: 46 + (i % 3) * 9, wink: i % 3 === 1 }
})
const BITS = Array.from({ length: 22 }, (_, i) => {
  const angle = (i / 22) * Math.PI * 2 + (i % 2) * 0.14
  const reach = 0.8 + ((i * 7) % 11) / 6
  return { dx: Math.cos(angle) * reach, dy: Math.sin(angle) * reach, shape: i % 3 }
})

/** The FoundyChess signature for a brilliant move. Never blocks the board. */
export function BrilliantBurst({ style, delay }: { style: { left: string; top: string }; delay: number }) {
  const column = parseFloat(style.left) / 12.5
  const row = parseFloat(style.top) / 12.5
  return (
    <div aria-hidden data-testid="brilliant-burst" className="pointer-events-none absolute inset-0 z-10 overflow-hidden rounded-[5px]" style={vars({ '--fx-delay': `${delay}ms` })}>
      <div className="absolute size-[12.5%]" style={style}>
        <span className="fx fx-gold-pulse" />
        <span className="fx fx-gold-ring" />
        {BITS.map((bit, i) => (
          <span key={i} className={`fx fx-bit fx-bit-${bit.shape}`} style={vars({ '--dx': `${bit.dx * 500}%`, '--dy': `${bit.dy * 500}%` })} />
        ))}
        {HEADS.map((head, i) => (
          <span
            key={i}
            className="fx fx-doge"
            style={vars({ '--dx': `${(head.dx * 100 * 100) / head.size}%`, '--dy': `${(head.dy * 100 * 100) / head.size}%`, '--turn': `${head.turn}deg`, width: `${head.size}%`, height: `${head.size}%`, left: `${(100 - head.size) / 2}%`, top: `${(100 - head.size) / 2}%` })}
          >
            <ShibaHead wink={head.wink} />
          </span>
        ))}
      </div>
      <p
        className="fx fx-label"
        style={{ left: `${Math.min(6, Math.max(2, column + 0.5)) * 12.5}%`, top: `${(row < 2 ? row + 1.55 : row - 0.55) * 12.5}%` }}
      >
        BRILLIANT!!
      </p>
    </div>
  )
}
