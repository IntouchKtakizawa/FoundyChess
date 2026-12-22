import { useId, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { DISPLAY_INFO, displayKind } from '@/features/analysis/display'
import { expectedWhite, formatScore } from '@/features/engine/score'
import type { Score, StoredReview } from '@/types'
import { clamp, cx } from '@/utils'

const WIDTH = 1000
const HEIGHT = 150

/** Orange strength for a loss of expected score. A quarter point lost is full heat. */
export function heat(loss: number): string {
  const strength = Math.round(clamp(loss / 0.25, 0, 1) * 100)
  return strength < 6 ? 'var(--raised)' : `color-mix(in oklab, var(--accent) ${strength}%, var(--raised))`
}

/**
 * The story of one game: expected score on top, and below it one heat cell per move
 * that glows where the mover gave something away. Click, drag or use the arrow keys.
 */
export function GameTrace({ review, ply, onSelect }: { review: StoredReview; ply: number; onSelect: (ply: number) => void }) {
  const plot = useRef<HTMLDivElement>(null)
  const [hover, setHover] = useState<number | null>(null)
  const clip = useId()
  const total = review.moves.length
  const scores = useMemo<Score[]>(() => [review.startScore, ...review.moves.map((move) => move.score)], [review])
  const x = (index: number) => (total ? (index / total) * WIDTH : 0)
  const y = (score: Score) => (1 - expectedWhite(score)) * HEIGHT
  const points = scores.map((score, index) => `${x(index).toFixed(1)},${y(score).toFixed(1)}`)

  const plyAt = (event: PointerEvent) => {
    const rect = plot.current!.getBoundingClientRect()
    return clamp(Math.round(((event.clientX - rect.left) / rect.width) * total), 0, total)
  }
  const onKeyDown = (event: KeyboardEvent) => {
    const next = { ArrowLeft: ply - 1, ArrowDown: ply - 1, ArrowRight: ply + 1, ArrowUp: ply + 1, Home: 0, End: total }[event.key]
    if (next === undefined) return
    event.preventDefault()
    onSelect(clamp(next, 0, total))
  }

  const describe = (index: number) => {
    const move = review.moves[index - 1]
    if (!move) return { title: 'Start', detail: formatScore(review.startScore) }
    const number = Math.ceil(index / 2)
    return {
      title: `${moveNumber(move.fenBefore) ?? number}${move.side === 'w' ? '.' : '…'} ${move.san}`,
      detail: `${formatScore(move.score)}, ${DISPLAY_INFO[displayKind(move)].label}`,
    }
  }
  const shown = hover ?? null
  const current = describe(ply)

  return (
    <figure>
      <div
        ref={plot}
        role="slider"
        tabIndex={0}
        aria-label="Game evaluation. Choose a move."
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={ply}
        aria-valuetext={`${current.title}, ${current.detail}`}
        data-testid="game-trace"
        onKeyDown={onKeyDown}
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture(event.pointerId)
          onSelect(plyAt(event))
        }}
        onPointerMove={(event) => {
          const at = plyAt(event)
          setHover(at)
          if (event.buttons === 1) onSelect(at)
        }}
        onPointerLeave={() => setHover(null)}
        className="relative cursor-pointer touch-pan-y rounded-lg outline-offset-2"
      >
        <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} preserveAspectRatio="none" className="block h-24 w-full rounded-t-lg sm:h-28" aria-hidden>
          <clipPath id={clip}>
            <rect width={WIDTH} height={HEIGHT} />
          </clipPath>
          <g clipPath={`url(#${clip})`}>
            <rect width={WIDTH} height={HEIGHT} fill="var(--eval-black)" />
            <polygon points={`0,${HEIGHT} ${points.join(' ')} ${WIDTH},${HEIGHT}`} fill="var(--eval-white)" />
            <polyline points={points.join(' ')} fill="none" stroke="var(--accent)" strokeWidth="2.5" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
            <line x1="0" x2={WIDTH} y1={HEIGHT / 2} y2={HEIGHT / 2} stroke="#8b93a1" strokeWidth="1" strokeDasharray="4 5" vectorEffect="non-scaling-stroke" />
          </g>
        </svg>
        {review.critical.map((at) => {
          const move = review.moves[at - 1]
          if (!move) return null
          return (
            <span
              key={at}
              aria-hidden
              className="pointer-events-none absolute size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-surface"
              style={{ left: `${(at / total) * 100}%`, top: `calc((100% - 1.25rem) * ${1 - expectedWhite(move.score)})`, background: DISPLAY_INFO[displayKind(move)].color }}
            />
          )
        })}
        <div className="flex h-5 gap-px overflow-hidden rounded-b-lg bg-line pt-px" aria-hidden>
          {review.moves.map((move) => (
            <span key={move.ply} className="flex-1" style={{ background: heat(move.loss) }} />
          ))}
        </div>
        <span aria-hidden className="pointer-events-none absolute inset-y-0 w-0.5 -translate-x-1/2 bg-accent/80" style={{ left: `${total ? (ply / total) * 100 : 0}%` }} />
        <span
          aria-hidden
          className="pointer-events-none absolute size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-surface bg-accent"
          style={{ left: `${total ? (ply / total) * 100 : 0}%`, top: `calc((100% - 1.25rem) * ${1 - expectedWhite(scores[clamp(ply, 0, total)] ?? review.startScore)})` }}
        />
        {shown !== null && (
          <div
            aria-hidden
            className={cx(
              'pointer-events-none absolute -top-2 z-10 -translate-y-full rounded-md border border-line-strong bg-raised px-2.5 py-1.5 text-[0.8125rem] whitespace-nowrap shadow-(--shadow)',
              shown / total > 0.8 ? '-translate-x-full' : shown / total < 0.2 ? '' : '-translate-x-1/2',
            )}
            style={{ left: `${(shown / total) * 100}%` }}
          >
            <span className="font-mono font-semibold">{describe(shown).title}</span>
            <span className="ml-2 text-muted">{describe(shown).detail}</span>
          </div>
        )}
      </div>
      <figcaption className="mt-1.5 flex items-center gap-2 text-[0.75rem] text-muted">
        <span aria-hidden className="flex shrink-0 gap-px">
          {[0.04, 0.12, 0.25].map((loss) => (
            <span key={loss} className="size-2.5 rounded-sm border border-line" style={{ background: heat(loss) }} />
          ))}
        </span>
        Heat shows how much each move gave away. Light area: White's expected score.
      </figcaption>
    </figure>
  )
}

const moveNumber = (fen: string) => Number(fen.split(' ')[5]) || undefined
