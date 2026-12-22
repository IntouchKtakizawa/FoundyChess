import { Timer } from 'lucide-react'
import { memo, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { DISPLAY_INFO, displayKind, type DisplayKind } from '@/features/analysis/display'
import { expectedWhite, formatScore } from '@/features/engine/score'
import { PHASE_LABELS } from '@/features/stats/aggregate'
import type { ReviewedMove, Score, StoredReview } from '@/types'
import { clamp, cx } from '@/utils'
import { ClassIcon, ICON_FILL } from './ClassIcon'
import { formatSpent } from './lines'
import { phaseStarts, traceRuns } from './trace'

const WIDTH = 1000
const HEIGHT = 100
const PAGE = 10
/** Classes that get their icon on the line. An inaccuracy gets a small dot, so that the big moments stand out. */
const MARKED: DisplayKind[] = ['brilliant', 'great', 'mistake', 'missed', 'blunder']

/** Orange strength for a loss of expected score. A quarter point lost is full heat. */
export function heat(loss: number): string {
  const strength = Math.round(clamp(loss / 0.25, 0, 1) * 100)
  return strength < 6 ? 'var(--raised)' : `color-mix(in oklab, var(--accent) ${strength}%, var(--raised))`
}

const percent = (value: number) => `${value * 100}%`

interface Props {
  review: StoredReview
  ply: number
  onSelect: (ply: number) => void
  /** Seconds spent, by index of the move in the review. Undefined entries are unknown. */
  times?: readonly (number | undefined)[]
}

/**
 * The course of one game: White's expected score after every move, the moves that changed it, the
 * phases, and how long each move took. Click, drag or use the arrow keys to move through the game.
 */
export function GameTrace({ review, ply, onSelect, times }: Props) {
  const plot = useRef<HTMLDivElement>(null)
  const [hover, setHover] = useState<number | null>(null)
  const [showTimes, setShowTimes] = useState(true)
  const total = review.moves.length
  const scores = useMemo<(Score | null | undefined)[]>(() => [review.startScore, ...review.moves.map((move) => move.score)], [review])
  const timed = Boolean(times?.some((value) => value !== undefined))

  const plyAt = (event: PointerEvent) => {
    const rect = plot.current!.getBoundingClientRect()
    return clamp(Math.round(((event.clientX - rect.left) / rect.width) * total), 0, total)
  }
  const onKeyDown = (event: KeyboardEvent) => {
    const next = { ArrowLeft: ply - 1, ArrowDown: ply - 1, ArrowRight: ply + 1, ArrowUp: ply + 1, PageDown: ply - PAGE, PageUp: ply + PAGE, Home: 0, End: total }[event.key]
    if (next === undefined) return
    event.preventDefault()
    onSelect(clamp(next, 0, total))
  }

  const describe = (index: number) => {
    const move = review.moves[index - 1]
    const score = scores[index]
    const evaluation = score ? formatScore(score) : 'not evaluated'
    if (!move) return { title: 'Start', kind: null, evaluation, spent: undefined }
    const spent = times?.[index - 1]
    return {
      title: `${move.fenBefore.split(' ')[5] ?? Math.ceil(index / 2)}${move.side === 'w' ? '.' : '…'} ${move.san}`,
      kind: displayKind(move),
      evaluation,
      spent: spent === undefined ? undefined : formatSpent(spent),
    }
  }
  const current = describe(ply)
  const pointed = hover === null ? null : describe(hover)
  const at = total ? ply / total : 0
  const score = scores[ply]

  return (
    <figure className="game-trace">
      <figcaption className="flex h-6 items-center gap-2 text-[0.75rem] text-muted">
        <span className="truncate">
          <span className="font-mono font-semibold text-text">{current.title}</span>
          <span className="ml-2 font-mono">{current.evaluation}</span>
          {current.kind && <span className="ml-2">{DISPLAY_INFO[current.kind].label}</span>}
          {current.spent && <span className="ml-2">{current.spent}</span>}
        </span>
        <span className="ml-auto shrink-0" title="Expected score counts a win as 1 and a draw as half. It comes from the evaluation, not from the result.">
          White's expected score
        </span>
        {timed && (
          <button
            type="button"
            aria-pressed={showTimes}
            aria-label="Time per move"
            title={showTimes ? 'Hide time per move' : 'Show time per move'}
            onClick={() => setShowTimes((value) => !value)}
            className={cx('inline-flex size-6 shrink-0 items-center justify-center rounded pointer-coarse:size-11', showTimes ? 'text-accent-text' : 'text-muted hover:text-text')}
          >
            <Timer size={14} aria-hidden />
          </button>
        )}
      </figcaption>
      <div
        ref={plot}
        role="slider"
        tabIndex={0}
        aria-label="Game evaluation. Choose a move."
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={ply}
        aria-valuetext={`${current.title}, ${current.evaluation}${current.kind ? `, ${DISPLAY_INFO[current.kind].label}` : ''}${current.spent ? `, ${current.spent} spent` : ''}`}
        data-testid="game-trace"
        onKeyDown={onKeyDown}
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture(event.pointerId)
          onSelect(plyAt(event))
        }}
        onPointerMove={(event) => {
          const next = plyAt(event)
          setHover(next)
          if (event.buttons === 1 && next !== ply) onSelect(next)
        }}
        onPointerLeave={() => setHover(null)}
        className="relative cursor-pointer touch-pan-y outline-offset-2"
      >
        <div className="relative h-[5.5rem]">
          <Plot scores={scores} moves={review.moves} />
          <span aria-hidden className="pointer-events-none absolute inset-y-0 w-px bg-accent" style={{ left: percent(at) }} />
          {score && (
            <span
              aria-hidden
              className="pointer-events-none absolute size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-surface bg-accent"
              style={{ left: percent(at), top: percent(1 - expectedWhite(score)) }}
            />
          )}
        </div>
        {timed && showTimes && <TimeBars moves={review.moves} times={times!} />}
        {hover !== null && <span aria-hidden className="pointer-events-none absolute inset-y-0 w-px bg-[#8b93a1]" style={{ left: percent(hover / (total || 1)) }} />}
        {pointed && (
          <div
            aria-hidden
            data-testid="trace-tip"
            className={cx(
              'pointer-events-none absolute top-0 z-10 flex -translate-y-[calc(100%+3px)] items-center gap-1.5 rounded border border-line-strong bg-raised px-1.5 py-0.5 text-[0.75rem] whitespace-nowrap shadow-(--shadow)',
              hover! / total > 0.7 ? '-translate-x-full' : hover! / total < 0.3 ? '' : '-translate-x-1/2',
            )}
            style={{ left: percent(hover! / (total || 1)) }}
          >
            <span className="font-mono font-semibold">{pointed.title}</span>
            <span className="font-mono text-muted">{pointed.evaluation}</span>
            {pointed.kind && (
              <span className="inline-flex items-center gap-1">
                <ClassIcon kind={pointed.kind} size={12} />
                {DISPLAY_INFO[pointed.kind].label}
              </span>
            )}
            {pointed.spent && <span className="text-muted">{pointed.spent}</span>}
          </div>
        )}
      </div>
    </figure>
  )
}

/** The part that does not change while stepping through the game. */
const Plot = memo(function Plot({ scores, moves }: { scores: readonly (Score | null | undefined)[]; moves: readonly ReviewedMove[] }) {
  const total = moves.length || 1
  const x = (index: number) => ((index / total) * WIDTH).toFixed(1)
  const y = (score: Score) => ((1 - expectedWhite(score)) * HEIGHT).toFixed(1)
  const runs = traceRuns(scores).map(({ from, to }) => ({ from, to, points: scores.slice(from, to + 1).map((score, index) => `${x(from + index)},${y(score!)}`).join(' ') }))
  const phases = phaseStarts(moves)
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0">
      <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} preserveAspectRatio="none" className="absolute inset-0 size-full rounded-sm" style={{ background: 'var(--raised)' }}>
        {runs.map(({ from, to, points }) => (
          <g key={from}>
            <rect x={x(from)} width={((to - from) / total) * WIDTH} height={HEIGHT} fill="var(--eval-black)" />
            <polygon points={`${x(from)},${HEIGHT} ${points} ${x(to)},${HEIGHT}`} fill="var(--eval-white)" />
          </g>
        ))}
        <line x1="0" x2={WIDTH} y1={HEIGHT / 2} y2={HEIGHT / 2} stroke="#8b93a1" strokeWidth="1" vectorEffect="non-scaling-stroke" />
        {phases.slice(1).map(({ index }) => (
          <line key={index} x1={x(index)} x2={x(index)} y1="0" y2={HEIGHT} stroke="#8b93a1" strokeWidth="1" strokeDasharray="2 3" vectorEffect="non-scaling-stroke" />
        ))}
        {runs.map(({ from, points }) => (
          <polyline key={from} points={points} fill="none" stroke="var(--accent)" strokeWidth="1.75" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
        ))}
      </svg>
      {phases.map(({ phase, index }, order) => {
        const width = ((phases[order + 1]?.index ?? moves.length) - index) / total
        // A phase of a few moves has no room for its name.
        return width < 0.2 ? null : (
          <span key={index} className="absolute top-0.5 rounded-sm bg-[#1b1e24]/75 px-1 text-[0.625rem] leading-[1.4] text-[#eef0f3]" style={{ left: `calc(${percent(index / total)} + 3px)` }}>
            {PHASE_LABELS[phase]}
          </span>
        )
      })}
      {moves.map((move, index) => {
        const kind = displayKind(move)
        const marked = MARKED.includes(kind)
        if (!move.score || (!marked && kind !== 'inaccuracy')) return null
        const style = { left: percent((index + 1) / total), top: percent(clamp(1 - expectedWhite(move.score), 0.07, 0.93)) }
        return marked ? (
          <span key={move.ply} data-mark={kind} className="absolute flex -translate-x-1/2 -translate-y-1/2" style={style}>
            <ClassIcon kind={kind} size={13} />
          </span>
        ) : (
          <span key={move.ply} data-mark={kind} className="absolute size-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full border border-[#14110a]" style={{ ...style, background: ICON_FILL.inaccuracy }} />
        )
      })}
    </div>
  )
})

/** White's times grow upwards and Black's downwards from one line. The longest think of the game fills its half. */
const TimeBars = memo(function TimeBars({ moves, times }: { moves: readonly ReviewedMove[]; times: readonly (number | undefined)[] }) {
  const longest = Math.max(...times.map((value) => value ?? 0), 1)
  const width = 100 / (moves.length || 1)
  return (
    <div aria-hidden data-testid="time-bars" className="pointer-events-none relative mt-1 h-9">
      <span className="absolute inset-x-0 top-1/2 h-px bg-line-strong" />
      {moves.map((move, index) => {
        const spent = times[index]
        if (spent === undefined) return null
        const height = `${Math.max(2, (spent / longest) * 50)}%`
        // Centred on the point of the move in the graph above.
        return (
          <span
            key={move.ply}
            className={cx('absolute min-w-[2px] -translate-x-1/2', move.side === 'w' ? 'bottom-1/2 bg-text' : 'top-1/2 bg-faint')}
            style={{ left: percent((index + 1) / (moves.length || 1)), width: `${width * 0.7}%`, height }}
          />
        )
      })}
      <span className="absolute top-0 left-0 rounded-sm bg-surface/85 pr-1 text-[0.625rem] leading-none text-muted">Time per move, longest {formatSpent(longest)}</span>
    </div>
  )
})
