import { useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import { buttonClass } from '@/components/ui'
import { cx } from '@/utils'
import { niceTicks, timeTicks, useChartWidth } from './scale'

export interface TrendPoint {
  /** First line of the tooltip, usually a date. */
  title: string
  /** Optional second line, such as an opponent. */
  sub?: string
  /** Short text for the horizontal axis. */
  tick: string
  value: number
  /** A smoothed value drawn as the line when the raw values are dots. */
  average?: number
  /** Moment of the point. When every point has one, the horizontal axis is true to time. */
  at?: number
}

const M = { l: 42, r: 14, t: 10, b: 26 }

/**
 * An interactive line chart drawn in SVG. Hover or touch moves a crosshair and shows the value; the
 * arrow keys do the same from the keyboard, and the chart can be swapped for a table of the same numbers.
 */
export function TrendChart({
  points,
  label,
  valueName,
  table,
  format = (n) => String(Math.round(n)),
  domain,
  dots,
  onSelect,
  height = 240,
  averageName = '5-game average',
}: {
  points: readonly TrendPoint[]
  label: string
  valueName: string
  table: ReactNode
  format?: (value: number) => string
  domain?: [number, number]
  /** Draw each value as a dot and the average as the line. */
  dots?: boolean
  onSelect?: (index: number) => void
  height?: number
  /** What the average is called in the tooltip. */
  averageName?: string
}) {
  const [cursor, setActive] = useState<number | null>(null)
  const [asTable, setAsTable] = useState(false)
  const [ref, width] = useChartWidth(asTable)
  const n = points.length
  if (!n) return <p className="text-muted">No data for this selection.</p>
  const active = cursor === null ? null : Math.min(cursor, n - 1)
  const values = points.flatMap((p) => (p.average === undefined ? [p.value] : [p.value, p.average]))
  const lo = domain?.[0] ?? Math.min(...values)
  const hi = domain?.[1] ?? Math.max(...values)
  const pad = domain ? 0 : Math.max((hi - lo) * 0.12, 1)
  const [min, max] = [lo - pad, hi + pad]
  const plotW = Math.max(40, width - M.l - M.r)
  const plotH = height - M.t - M.b
  const [start, end] = [points[0]!.at, points[n - 1]!.at]
  const timed = start !== undefined && end !== undefined && end > start && points.every((p) => p.at !== undefined)
  const xAt = (time: number) => M.l + ((time - start!) / (end! - start!)) * plotW
  const x = (i: number) => (timed ? xAt(points[i]!.at!) : M.l + (n > 1 ? (i / (n - 1)) * plotW : plotW / 2))
  const y = (v: number) => M.t + (1 - (v - min) / (max - min || 1)) * plotH
  const lineOf = (pick: (p: TrendPoint) => number) => points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(pick(p)).toFixed(1)}`).join(' ')
  const main = dots ? lineOf((p) => p.average ?? p.value) : lineOf((p) => p.value)
  const ticks = niceTicks(min, max)
  const dates = timed ? timeTicks(start, end, Math.max(2, Math.min(8, Math.floor(plotW / 72)))) : []
  const xTicks = dates.length > 1 ? [] : n === 1 ? [0] : n < 3 || width < 300 ? [0, n - 1] : [0, Math.floor((n - 1) / 2), n - 1]

  const at = (event: PointerEvent<SVGSVGElement>) => {
    const box = event.currentTarget.getBoundingClientRect()
    if (timed) {
      const px = event.clientX - box.left
      return points.reduce((best, _, i) => (Math.abs(x(i) - px) < Math.abs(x(best) - px) ? i : best), 0)
    }
    const rel = (event.clientX - box.left - M.l) / plotW
    return Math.max(0, Math.min(n - 1, Math.round(rel * (n - 1))))
  }
  const onKey = (event: KeyboardEvent) => {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key as 'ArrowLeft' | 'ArrowRight']
    if (event.key === 'Home') setActive(0)
    else if (event.key === 'End') setActive(n - 1)
    else if (step) setActive((current) => Math.max(0, Math.min(n - 1, (current ?? n) + step)))
    else if (event.key === 'Enter' && active !== null && onSelect) onSelect(active)
    else if (event.key === 'Escape') setActive(null)
    else return
    event.preventDefault()
  }

  const shown = active === null ? null : points[active]!
  const tipLeft = active === null ? 0 : Math.min(Math.max(x(active), 80), width - 80)

  return (
    <div>
      {asTable ? (
        table
      ) : (
        <div
          ref={ref}
          tabIndex={0}
          role="group"
          aria-label={`${label}. Use the left and right arrow keys to read each point${onSelect ? ' and Enter to open the game' : ''}.`}
          onKeyDown={onKey}
          onFocus={() => setActive((current) => current ?? n - 1)}
          onBlur={() => setActive(null)}
          className="relative overflow-hidden rounded-lg outline-offset-4 select-none focus-visible:outline-2 focus-visible:outline-accent"
          style={{ height }}
        >
          <svg
            aria-hidden
            width={width}
            height={height}
            className={cx('block touch-pan-y overflow-visible', onSelect && 'cursor-pointer')}
            onPointerMove={(event) => setActive(at(event))}
            onPointerLeave={() => document.activeElement !== ref.current && setActive(null)}
            onClick={(event) => onSelect?.(at(event as unknown as PointerEvent<SVGSVGElement>))}
          >
            {ticks.map((tick) => (
              <g key={tick}>
                <line x1={M.l} x2={width - M.r} y1={y(tick)} y2={y(tick)} stroke="var(--line)" shapeRendering="crispEdges" />
                <text x={M.l - 8} y={y(tick)} textAnchor="end" dominantBaseline="middle" fontSize="11" fill="var(--muted)">
                  {format(tick)}
                </text>
              </g>
            ))}
            {dates.length > 1 &&
              dates.map(({ at: time, label: text }) => {
                const left = xAt(time)
                return (
                  <g key={time}>
                    <line x1={left} x2={left} y1={M.t + plotH} y2={M.t + plotH + 4} stroke="var(--line-strong)" shapeRendering="crispEdges" />
                    <text x={left} y={height - 6} textAnchor={left < M.l + 16 ? 'start' : left > width - M.r - 20 ? 'end' : 'middle'} fontSize="11" fill="var(--muted)">
                      {text}
                    </text>
                  </g>
                )
              })}
            {xTicks.map((i, k) => (
              <text key={i} x={x(i)} y={height - 6} textAnchor={k === 0 ? 'start' : k === xTicks.length - 1 ? 'end' : 'middle'} fontSize="11" fill="var(--muted)">
                {points[i]?.tick}
              </text>
            ))}
            {dots &&
              points.map((p, i) => <circle key={i} cx={x(i)} cy={y(p.value)} r={i === active ? 5 : n > 150 ? 2 : 3} fill="var(--faint)" opacity={i === active ? 1 : 0.75} />)}
            <path d={main} fill="none" stroke="var(--accent-text)" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
            {!dots && n > 0 && <circle cx={x(n - 1)} cy={y(points[n - 1]!.value)} r="4" fill="var(--accent)" />}
            {active !== null && (
              <g>
                <line x1={x(active)} x2={x(active)} y1={M.t} y2={M.t + plotH} stroke="var(--muted)" strokeDasharray="3 3" />
                <circle cx={x(active)} cy={y(shown!.value)} r="6" fill="var(--surface)" stroke="var(--accent-text)" strokeWidth="2.5" />
              </g>
            )}
          </svg>
          {shown && (
            <div
              aria-hidden
              className="pointer-events-none absolute top-1 z-10 w-40 -translate-x-1/2 rounded-lg border border-line-strong bg-raised px-3 py-2 shadow-(--shadow)"
              style={{ left: tipLeft }}
            >
              <p className="truncate text-[0.75rem] text-muted">{shown.title}</p>
              <p className="stat-num text-lg">
                {format(shown.value)} <span className="text-[0.6875rem] font-medium text-muted">{valueName}</span>
              </p>
              {dots && shown.average !== undefined && <p className="text-[0.75rem] text-muted">{averageName} {format(shown.average)}</p>}
              {shown.sub && <p className="truncate text-[0.75rem] text-muted">{shown.sub}</p>}
            </div>
          )}
          <p className="sr-only" aria-live="polite">
            {shown ? `${shown.title}: ${format(shown.value)} ${valueName}${shown.sub ? `, ${shown.sub}` : ''}` : ''}
          </p>
        </div>
      )}
      <button type="button" className={buttonClass('ghost', 'sm', 'mt-2')} onClick={() => setAsTable((value) => !value)}>
        {asTable ? 'Show chart' : 'Show as table'}
      </button>
    </div>
  )
}
