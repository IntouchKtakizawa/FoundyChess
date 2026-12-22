import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import { buttonClass } from '@/components/ui'
import { clamp } from '@/utils'

export interface MoveSeries {
  id: string
  name: string
  /** One value per position on the axis. Null leaves a gap. */
  values: readonly (number | null)[]
  color: string
  dashed?: boolean
  /** Text for the tooltip in place of the formatted value. */
  notes?: readonly (string | undefined)[]
}

const M = { l: 46, r: 12, t: 12, b: 38 }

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

/** Runs of neighbouring positions that have a value, so that a gap is never drawn over. */
function runs(values: readonly (number | null)[]): [number, number][][] {
  const out: [number, number][][] = []
  values.forEach((value, index) => {
    if (value === null) return
    const last = out.at(-1)
    if (last && last.at(-1)![0] === index - 1) last.push([index, value])
    else out.push([[index, value]])
  })
  return out
}

/**
 * Lines over move numbers, with an optional band behind them. Pointer or arrow keys move a crosshair
 * that reads every line at once, and the chart can be swapped for a table of the same numbers.
 */
export function MoveChart({
  label,
  count,
  ticks,
  titleAt,
  series,
  band,
  max,
  yTicks,
  format,
  axis,
  baseline,
  table,
  height = 250,
}: {
  label: string
  /** Positions on the horizontal axis. */
  count: number
  ticks: readonly { at: number; text: string }[]
  /** First line of the tooltip. */
  titleAt: (index: number) => string
  series: readonly MoveSeries[]
  band?: { name: string; low: readonly (number | null)[]; high: readonly (number | null)[] }
  max: number
  yTicks: readonly number[]
  format: (value: number) => string
  /** Name of the horizontal axis. */
  axis: string
  /** A reference line, such as an even position. */
  baseline?: number
  table: ReactNode
  height?: number
}) {
  const [cursor, setCursor] = useState<number | null>(null)
  const [asTable, setAsTable] = useState(false)
  const [ref, width] = useWidth(asTable)
  const active = cursor === null ? null : clamp(cursor, 0, count - 1)
  const plotW = Math.max(40, width - M.l - M.r)
  const plotH = height - M.t - M.b
  const x = (index: number) => M.l + (count > 1 ? (index / (count - 1)) * plotW : plotW / 2)
  const y = (value: number) => M.t + (1 - clamp(value / max, 0, 1)) * plotH
  const path = (points: readonly [number, number][]) => points.map(([index, value], i) => `${i ? 'L' : 'M'}${x(index).toFixed(1)} ${y(value).toFixed(1)}`).join(' ')

  const at = (event: PointerEvent<SVGSVGElement>) => {
    const box = event.currentTarget.getBoundingClientRect()
    return clamp(Math.round(((event.clientX - box.left - M.l) / plotW) * (count - 1)), 0, count - 1)
  }
  const onKey = (event: KeyboardEvent) => {
    const step = { ArrowLeft: -1, ArrowRight: 1, PageUp: -10, PageDown: 10 }[event.key]
    if (event.key === 'Home') setCursor(0)
    else if (event.key === 'End') setCursor(count - 1)
    else if (step) setCursor((current) => clamp((current ?? 0) + step, 0, count - 1))
    else if (event.key === 'Escape') setCursor(null)
    else return
    event.preventDefault()
  }

  const readings =
    active === null
      ? []
      : series.map((line) => {
          const value = line.values[active] ?? null
          return { line, text: line.notes?.[active] ?? (value === null ? '–' : format(value)) }
        })
  const range = active !== null && band && band.low[active] !== null && band.low[active] !== undefined ? `${format(band.low[active]!)} to ${format(band.high[active]!)}` : null

  return (
    <div>
      {(series.length > 1 || band) && !asTable && (
        <p className="mb-2 flex flex-wrap gap-x-5 gap-y-1 text-[0.8125rem] text-muted">
          {series.map((line) => (
            <span key={line.id} className="flex min-w-0 items-center gap-2">
              <svg aria-hidden width="22" height="4" className="shrink-0">
                <line x1="1" x2="21" y1="2" y2="2" stroke={line.color} strokeWidth="2.5" strokeDasharray={line.dashed ? '5 4' : undefined} strokeLinecap="round" />
              </svg>
              <span className="truncate">{line.name}</span>
            </span>
          ))}
          {band && (
            <span className="flex items-center gap-2">
              <span aria-hidden className="h-3 w-5.5 rounded-xs bg-accent/20" />
              {band.name}
            </span>
          )}
        </p>
      )}
      {asTable ? (
        table
      ) : (
        <div
          ref={ref}
          tabIndex={0}
          role="group"
          aria-label={`${label}. Use the left and right arrow keys to read each point.`}
          onKeyDown={onKey}
          onFocus={() => setCursor((current) => current ?? 0)}
          onBlur={() => setCursor(null)}
          className="relative overflow-hidden rounded-lg outline-offset-4 select-none focus-visible:outline-2 focus-visible:outline-accent"
          style={{ height }}
        >
          <svg
            aria-hidden
            width={width}
            height={height}
            className="block touch-pan-y"
            onPointerMove={(event) => setCursor(at(event))}
            onPointerDown={(event) => setCursor(at(event))}
            onPointerLeave={() => document.activeElement !== ref.current && setCursor(null)}
          >
            {yTicks.map((tick) => (
              <g key={tick}>
                <line x1={M.l} x2={width - M.r} y1={y(tick)} y2={y(tick)} stroke={tick === baseline ? 'var(--line-strong)' : 'var(--line)'} />
                <text x={M.l - 8} y={y(tick)} textAnchor="end" dominantBaseline="middle" fontSize="11" fill="var(--muted)">
                  {format(tick)}
                </text>
              </g>
            ))}
            {ticks.map((tick) => (
              <text key={tick.at} x={x(tick.at)} y={M.t + plotH + 16} textAnchor={tick.at === count - 1 ? 'end' : 'middle'} fontSize="11" fill="var(--muted)">
                {tick.text}
              </text>
            ))}
            <text x={M.l + plotW / 2} y={height - 5} textAnchor="middle" fontSize="11" fill="var(--faint)">
              {axis}
            </text>
            {band &&
              runs(band.high).map((run) => (
                <path key={run[0]![0]} d={`${path(run)} ${[...run].reverse().map(([index]) => `L${x(index).toFixed(1)} ${y(band.low[index]!).toFixed(1)}`).join(' ')} Z`} fill="var(--accent)" fillOpacity="0.18" />
              ))}
            {series.map((line) =>
              runs(line.values).map((run) =>
                run.length === 1 ? (
                  <circle key={`${line.id}${run[0]![0]}`} cx={x(run[0]![0])} cy={y(run[0]![1])} r="4" fill={line.color} />
                ) : (
                  <path key={`${line.id}${run[0]![0]}`} d={path(run)} fill="none" stroke={line.color} strokeWidth="2" strokeDasharray={line.dashed ? '6 4' : undefined} strokeLinejoin="round" strokeLinecap="round" />
                ),
              ),
            )}
            {active !== null && (
              <g>
                <line x1={x(active)} x2={x(active)} y1={M.t} y2={M.t + plotH} stroke="var(--muted)" />
                {series.map((line) => {
                  const value = line.values[active] ?? null
                  return value === null ? null : <circle key={line.id} cx={x(active)} cy={y(value)} r="4.5" fill={line.color} stroke="var(--surface)" strokeWidth="2" />
                })}
              </g>
            )}
          </svg>
          {active !== null && (
            <div
              aria-hidden
              className="pointer-events-none absolute top-1 z-10 w-52 -translate-x-1/2 rounded-lg border border-line-strong bg-raised px-3 py-2 text-[0.8125rem] shadow-(--shadow)"
              style={{ left: clamp(x(active) + (x(active) > width / 2 ? -118 : 118), 106, Math.max(106, width - 106)) }}
            >
              <p className="truncate text-[0.75rem] text-muted">{titleAt(active)}</p>
              {readings.map(({ line, text }) => (
                <p key={line.id} className="mt-0.5 flex items-baseline gap-2">
                  <span className="size-2 shrink-0 rounded-full" style={{ background: line.color }} />
                  {series.length > 1 && <span className="min-w-0 flex-1 truncate text-muted">{line.name}</span>}
                  <span className="font-semibold tabular-nums">{text}</span>
                </p>
              ))}
              {range && <p className="mt-0.5 text-muted">Middle half {range}</p>}
            </div>
          )}
          <p className="sr-only" aria-live="polite">
            {active === null ? '' : `${titleAt(active)}: ${readings.map(({ line, text }) => `${line.name} ${text}`).join(', ')}${range ? `, middle half ${range}` : ''}`}
          </p>
        </div>
      )}
      <button type="button" className={buttonClass('ghost', 'sm', 'mt-1')} onClick={() => setAsTable((value) => !value)}>
        {asTable ? 'Show chart' : 'Show as table'}
      </button>
    </div>
  )
}
