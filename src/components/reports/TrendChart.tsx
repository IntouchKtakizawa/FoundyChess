import { useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import { buttonClass } from '@/components/ui'
import { cx } from '@/utils'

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
}

const M = { l: 42, r: 14, t: 14, b: 26 }

function niceTicks(min: number, max: number, count = 4): number[] {
  const span = max - min || 1
  const raw = span / count
  const pow = 10 ** Math.floor(Math.log10(raw))
  const step = [1, 2, 2.5, 5, 10].map((m) => m * pow).find((s) => s >= raw) ?? raw
  const first = Math.ceil(min / step) * step
  const out: number[] = []
  for (let v = first; v <= max + 1e-9; v += step) out.push(Math.round(v * 100) / 100)
  return out
}

function useWidth(asTable: boolean) {
  const ref = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(560)
  useEffect(() => {
    const node = ref.current
    if (!node) return
    setWidth(node.clientWidth || 560)
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(([entry]) => entry && setWidth(Math.round(entry.contentRect.width) || 560))
    observer.observe(node)
    return () => observer.disconnect()
  }, [asTable])
  return [ref, width] as const
}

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
}) {
  const [cursor, setActive] = useState<number | null>(null)
  const [asTable, setAsTable] = useState(false)
  const [ref, width] = useWidth(asTable)
  const gradient = useId()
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
  const x = (i: number) => M.l + (n > 1 ? (i / (n - 1)) * plotW : plotW / 2)
  const y = (v: number) => M.t + (1 - (v - min) / (max - min || 1)) * plotH
  const lineOf = (pick: (p: TrendPoint) => number) => points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(pick(p)).toFixed(1)}`).join(' ')
  const main = dots ? lineOf((p) => p.average ?? p.value) : lineOf((p) => p.value)
  const ticks = niceTicks(min, max)
  const xTicks = n === 1 ? [0] : n < 3 || width < 300 ? [0, n - 1] : [0, Math.floor((n - 1) / 2), n - 1]

  const at = (event: PointerEvent<SVGSVGElement>) => {
    const box = event.currentTarget.getBoundingClientRect()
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
            <defs>
              <linearGradient id={gradient} x1="0" x2="0" y1="0" y2="1">
                <stop offset="0" stopColor="var(--accent)" stopOpacity="0.18" />
                <stop offset="1" stopColor="var(--accent)" stopOpacity="0" />
              </linearGradient>
            </defs>
            {ticks.map((tick) => (
              <g key={tick}>
                <line x1={M.l} x2={width - M.r} y1={y(tick)} y2={y(tick)} stroke="var(--line)" strokeDasharray="2 4" />
                <text x={M.l - 8} y={y(tick)} textAnchor="end" dominantBaseline="middle" fontSize="11" fill="var(--muted)">
                  {format(tick)}
                </text>
              </g>
            ))}
            {xTicks.map((i, k) => (
              <text key={i} x={x(i)} y={height - 6} textAnchor={k === 0 ? 'start' : k === xTicks.length - 1 ? 'end' : 'middle'} fontSize="11" fill="var(--muted)">
                {points[i]?.tick}
              </text>
            ))}
            {n > 1 && <path d={`${main} L${x(n - 1)} ${M.t + plotH} L${x(0)} ${M.t + plotH} Z`} fill={`url(#${gradient})`} />}
            {dots &&
              points.map((p, i) => <circle key={i} cx={x(i)} cy={y(p.value)} r={i === active ? 5 : 3.5} fill="var(--faint)" opacity={i === active ? 1 : 0.75} />)}
            <path d={main} fill="none" stroke="var(--accent-text)" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
            {!dots && n > 0 && <circle cx={x(n - 1)} cy={y(points[n - 1]!.value)} r="4" fill="var(--accent)" />}
            {active !== null && (
              <g>
                <line x1={x(active)} x2={x(active)} y1={M.t} y2={M.t + plotH} stroke="var(--muted)" strokeDasharray="3 3" />
                <circle cx={x(active)} cy={y(shown!.value)} r="6" fill="var(--surface)" stroke="var(--accent-text)" strokeWidth="3" />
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
              {dots && shown.average !== undefined && <p className="text-[0.75rem] text-muted">5-game average {format(shown.average)}</p>}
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
