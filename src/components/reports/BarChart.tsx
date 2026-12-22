import { useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import { buttonClass } from '@/components/ui'
import { niceTicks, useChartWidth } from './scale'

export interface BarPart {
  key: string
  label: string
  color: string
}

export interface Bar {
  key: string
  /** First line of the tooltip. */
  title: string
  /** Axis label, or empty for none. */
  tick: string
  /** One value per part, in the order of the parts. Null when the sample is too small to draw. */
  values: readonly number[] | null
  /** Second line of the tooltip: the sample, or why there is no bar. */
  note: string
}

const M = { l: 34, r: 12, t: 10, b: 24 }

/**
 * Upright bars, stacked when there is more than one part. Pointer or arrow keys read each bar, and a
 * table with the same numbers can replace the chart.
 */
export function BarChart({
  bars,
  parts,
  label,
  valueName,
  table,
  format = (n) => String(Math.round(n)),
  height = 200,
  tickAt = 'middle',
  endTick,
  whole,
}: {
  bars: readonly Bar[]
  parts: readonly BarPart[]
  label: string
  valueName: string
  table: ReactNode
  format?: (value: number) => string
  height?: number
  /** "start" puts the label at the left edge of the bar, for bins that begin at a number. */
  tickAt?: 'middle' | 'start'
  /** Label for the right edge of the last bin. */
  endTick?: string
  /** The values are counts, so the axis has whole numbers only. */
  whole?: boolean
}) {
  const [cursor, setCursor] = useState<number | null>(null)
  const [asTable, setAsTable] = useState(false)
  const [ref, width] = useChartWidth(asTable)
  const n = bars.length
  if (!n) return <p className="text-muted">No data for this selection.</p>
  const active = cursor === null ? null : Math.min(cursor, n - 1)
  const total = (bar: Bar) => (bar.values ?? []).reduce((a, b) => a + b, 0)
  const top = Math.max(1, ...bars.map(total))
  const ticks = niceTicks(0, top, 4).filter((tick) => !whole || Number.isInteger(tick))
  const max = Math.max(top * 1.05, ticks.at(-1)!)
  const plotW = Math.max(40, width - M.l - M.r)
  const plotH = height - M.t - M.b
  const slot = plotW / n
  const barW = Math.min(tickAt === 'start' ? Infinity : 44, Math.max(2, slot - (slot > 8 ? 2 : 1)))
  const left = (i: number) => M.l + slot * i + (slot - barW) / 2
  const y = (value: number) => M.t + (1 - value / max) * plotH
  // Every k-th label, so that neighbours keep about 44 px between them.
  const every = Math.max(1, Math.ceil(44 / slot))

  const at = (event: PointerEvent<SVGSVGElement>) => Math.max(0, Math.min(n - 1, Math.floor((event.clientX - event.currentTarget.getBoundingClientRect().left - M.l) / slot)))
  const onKey = (event: KeyboardEvent) => {
    if (event.key === 'ArrowLeft') setCursor((current) => Math.max(0, (current ?? n) - 1))
    else if (event.key === 'ArrowRight') setCursor((current) => Math.min(n - 1, (current ?? -1) + 1))
    else if (event.key === 'Home') setCursor(0)
    else if (event.key === 'End') setCursor(n - 1)
    else if (event.key === 'Escape') setCursor(null)
    else return
    event.preventDefault()
  }

  const shown = active === null ? null : bars[active]!
  const tipLeft = active === null ? 0 : Math.min(Math.max(left(active) + barW / 2, 88), width - 88)
  const spoken = shown && (shown.values ? parts.map((part, i) => `${part.label} ${format(shown.values![i] ?? 0)}`).join(', ') : 'not shown')

  return (
    <div>
      {parts.length > 1 && (
        <ul className="mb-1 flex flex-wrap gap-x-4 gap-y-1 text-[0.75rem] text-muted">
          {[...parts].reverse().map((part) => (
            <li key={part.key} className="flex items-center gap-1.5">
              <span aria-hidden className="size-2.5 rounded-[3px]" style={{ background: part.color }} />
              {part.label}
            </li>
          ))}
        </ul>
      )}
      {asTable ? (
        table
      ) : (
        <div
          ref={ref}
          tabIndex={0}
          role="group"
          aria-label={`${label}. Use the left and right arrow keys to read each bar.`}
          onKeyDown={onKey}
          onFocus={() => setCursor((current) => current ?? n - 1)}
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
            {ticks.map((tick) => (
              <g key={tick}>
                <line x1={M.l} x2={width - M.r} y1={y(tick)} y2={y(tick)} stroke={tick === 0 ? 'var(--line-strong)' : 'var(--line)'} shapeRendering="crispEdges" />
                <text x={M.l - 8} y={y(tick)} textAnchor="end" dominantBaseline="middle" fontSize="11" fill="var(--muted)">
                  {tick}
                </text>
              </g>
            ))}
            {active !== null && <rect x={M.l + slot * active} y={M.t} width={slot} height={plotH} fill="var(--text)" fillOpacity="0.06" />}
            {bars.map((bar, i) => {
              let base = 0
              return (
                <g key={bar.key}>
                  {bar.values?.map((value, k) => {
                    const from = base
                    base += value
                    const h = (value / max) * plotH
                    // One pixel of surface between stacked parts, taken from the part itself.
                    return value > 0 && <rect key={parts[k]!.key} x={left(i)} y={y(from + value)} width={barW} height={Math.max(1, h - (from > 0 ? 1 : 0))} rx={parts.length === 1 && barW > 6 ? 2 : 0} fill={parts[k]!.color} />
                  })}
                  {!bar.values && <line x1={left(i) + barW * 0.3} x2={left(i) + barW * 0.7} y1={y(0) - 5} y2={y(0) - 5} stroke="var(--muted)" strokeWidth="1.5" />}
                  {bar.tick && i % every === 0 && (
                    <text x={tickAt === 'start' ? M.l + slot * i : left(i) + barW / 2} y={height - 7} textAnchor="middle" fontSize="11" fill="var(--muted)">
                      {bar.tick}
                    </text>
                  )}
                </g>
              )
            })}
            {endTick && n % every === 0 && (
              <text x={width - M.r} y={height - 7} textAnchor="middle" fontSize="11" fill="var(--muted)">
                {endTick}
              </text>
            )}
          </svg>
          {shown && (
            <div aria-hidden className="pointer-events-none absolute top-0 z-10 w-44 -translate-x-1/2 rounded-lg border border-line-strong bg-raised px-3 py-2 text-[0.75rem] shadow-(--shadow)" style={{ left: tipLeft }}>
              <p className="truncate text-muted">{shown.title}</p>
              {shown.values && (
                <p className="text-sm font-semibold tabular-nums">
                  {format(total(shown))} <span className="text-[0.75rem] font-normal text-muted">{valueName}</span>
                </p>
              )}
              {shown.values && parts.length > 1 && (
                <ul>
                  {[...parts.keys()].reverse().map((i) => (
                    <li key={parts[i]!.key} className="flex justify-between gap-3 text-muted">
                      <span className="flex items-center gap-1.5">
                        <span className="size-2 rounded-xs" style={{ background: parts[i]!.color }} />
                        {parts[i]!.label}
                      </span>
                      <span className="text-text tabular-nums">{format(shown.values![i] ?? 0)}</span>
                    </li>
                  ))}
                </ul>
              )}
              <p className="text-muted">{shown.note}</p>
            </div>
          )}
          <p className="sr-only" aria-live="polite">
            {shown ? `${shown.title}: ${spoken}. ${shown.note}` : ''}
          </p>
        </div>
      )}
      <button type="button" className={buttonClass('ghost', 'sm', 'mt-1')} onClick={() => setAsTable((value) => !value)}>
        {asTable ? 'Show chart' : 'Show as table'}
      </button>
    </div>
  )
}
