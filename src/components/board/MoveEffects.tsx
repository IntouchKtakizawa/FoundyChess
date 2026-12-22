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

/** Length of the celebration once the piece has landed. Matches the animations in index.css. */
export const BURST_MS = 1000

const BITS = Array.from({ length: 6 }, (_, i) => {
  const angle = (i / 6) * Math.PI * 2 + 0.4
  const reach = 0.95 + (i % 2) * 0.3
  return { dx: Math.cos(angle) * reach, dy: Math.sin(angle) * reach }
})

/**
 * The FoundyChess signature for a brilliant move: a gold ring from the square, a few sparks, and
 * the Doge looking over its edge. He stands on the square above the piece, or below it on the top
 * row, so that the piece itself stays in view. Eight animated elements, and none takes a click.
 */
export function BrilliantBurst({ style, delay }: { style: { left: string; top: string }; delay: number }) {
  const row = Math.round(parseFloat(style.top) / 12.5)
  const below = row === 0
  return (
    <div aria-hidden data-testid="brilliant-burst" className="pointer-events-none absolute inset-0 z-10 overflow-hidden rounded-[5px]" style={vars({ '--fx-delay': `${delay}ms` })}>
      <div className="absolute size-[12.5%]" style={style}>
        <span className="fx fx-gold-ring" />
        {BITS.map((bit, i) => (
          <span key={i} className="fx fx-bit" style={vars({ '--dx': `${bit.dx * 700}%`, '--dy': `${bit.dy * 700}%` })} />
        ))}
        <span className="fx fx-doge" style={vars({ '--dy': below ? '84%' : '-84%', '--from': below ? '30%' : '-30%' })}>
          <ShibaHead wink />
        </span>
      </div>
    </div>
  )
}
