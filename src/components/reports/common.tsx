import { useState, type ReactNode } from 'react'
import { buttonClass } from '@/components/ui'
import type { GroupRow, Results } from '@/features/stats/aggregate'
import { cx } from '@/utils'
import { percent } from './model'

/** A date for a chart axis. Games with no known date get no label, never 1970. */
export const shortDate = (at: number) => (Number.isFinite(at) && at !== 0 ? new Date(at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : '')

/** "+4.2", "−3" or "0": a change with a real minus sign. */
export const signed = (value: number, digits = 0): string => {
  const text = Math.abs(value).toFixed(digits)
  return Number(text) === 0 ? text : `${value > 0 ? '+' : '−'}${text}`
}

export const toneOf = (value: number): string => (value > 0 ? 'text-pos' : value < 0 ? 'text-neg' : 'text-muted')

export const gameLink = (id: string): string => `/analysis?game=${encodeURIComponent(id)}`

export const textLink = 'font-medium text-accent-text underline underline-offset-4'

export interface Fact {
  label: string
  value: ReactNode
  note?: ReactNode
  tone?: 'pos' | 'neg'
}

/** A row of small figures for the top of a panel. Quieter than Figure, and it wraps on narrow screens. */
export function Facts({ items, className }: { items: readonly Fact[]; className?: string }) {
  return (
    <dl className={cx('flex flex-wrap gap-x-6 gap-y-2.5', className)}>
      {items.map((item) => (
        <div key={item.label} className="min-w-0">
          <dt className="text-[0.75rem] text-muted">{item.label}</dt>
          <dd className={cx('stat-num mt-0.5 text-[1.1875rem] leading-tight', item.tone === 'pos' && 'text-pos', item.tone === 'neg' && 'text-neg')}>{item.value}</dd>
          {item.note && <dd className="text-[0.75rem] text-muted">{item.note}</dd>}
        </div>
      ))}
    </dl>
  )
}

/** A wide table that scrolls inside its own box and can be reached by keyboard. */
export function TableBox({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="scroll-thin overflow-x-auto" tabIndex={0} role="group" aria-label={label}>
      <table className="stats-table">{children}</table>
    </div>
  )
}

/** The definition of a measure, where the number is read. */
export function Method({ children, title = 'How this is counted' }: { children: ReactNode; title?: string }) {
  return (
    <details className="mt-3 text-[0.8125rem] text-muted">
      <summary className="cursor-pointer font-medium hover:text-text pointer-coarse:min-h-11 pointer-coarse:content-center">{title}</summary>
      <div className="mt-1.5 max-w-prose space-y-1.5 leading-relaxed">{children}</div>
    </details>
  )
}

export const NotEnough = ({ children }: { children: ReactNode }) => <p className="text-sm text-muted">{children}</p>

export const PARTS = [
  { key: 'win', label: 'won', color: 'var(--pos)' },
  { key: 'draw', label: 'drawn', color: 'var(--line-strong)' },
  { key: 'loss', label: 'lost', color: 'var(--neg)' },
] as const

/**
 * Fills for stacked error bars. In the light theme the text colours of mistake and inaccuracy are too
 * close for colour-blind readers, so the inaccuracy fill is lifted towards its dark-theme yellow.
 */
export const ERROR_FILL = {
  blunder: 'var(--c-blunder)',
  missed: 'var(--c-missed)',
  mistake: 'var(--c-mistake)',
  inaccuracy: 'color-mix(in oklab, var(--c-inaccuracy) 55%, #f4e05a)',
} as const

/** Win, draw and loss as one bar with the counts written inside the segments that are wide enough. */
export function ResultBar({ row, className, thin }: { row: Pick<Results, 'win' | 'draw' | 'loss'>; className?: string; thin?: boolean }) {
  const total = row.win + row.draw + row.loss
  return (
    <span
      role="img"
      aria-label={`${row.win} won, ${row.draw} drawn, ${row.loss} lost`}
      className={cx('flex gap-0.5 overflow-hidden rounded bg-well', thin ? 'h-2' : 'h-5', className)}
    >
      {PARTS.map(
        (part) =>
          row[part.key] > 0 && (
            <span
              key={part.key}
              className="flex min-w-0 items-center justify-center text-[0.75rem] font-semibold"
              style={{ flexGrow: row[part.key], flexBasis: 0, background: part.color, color: part.key === 'draw' ? 'var(--text)' : 'var(--surface)' }}
            >
              {!thin && total > 0 && row[part.key] / total >= 0.12 ? row[part.key] : ''}
            </span>
          ),
      )}
    </span>
  )
}

export function Legend({ row }: { row: Pick<Results, 'win' | 'draw' | 'loss'> }) {
  return (
    <p className="flex flex-wrap gap-x-5 gap-y-1 text-sm">
      {PARTS.map((part) => (
        <span key={part.key} className="flex items-center gap-1.5">
          <span aria-hidden className="size-2.5 rounded-full" style={{ background: part.color }} />
          <span className="font-semibold tabular-nums">{row[part.key]}</span>
          <span className="text-muted">{part.label}</span>
        </span>
      ))}
    </p>
  )
}

export function DataTable({ head, children, visible }: { head: string[]; children: ReactNode; visible?: boolean }) {
  return (
    <div className={cx('scroll-thin overflow-auto', !visible && 'max-h-64')}>
      <table className="stats-table">
        <thead>
          <tr>
            {head.map((title) => (
              <th key={title}>{title}</th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  )
}

/** Finished games before a group shows a score, and reviewed games before it shows an accuracy. */
export const GROUP_MINIMUM = { games: 5, reviews: 3 } as const

/** The data table for a group of games, with a small result bar per row. */
export function GroupTable({ rows, first, limit = Infinity }: { rows: GroupRow[]; first: string; limit?: number }) {
  const [all, setAll] = useState(false)
  const shown = all ? rows : rows.slice(0, limit)
  const scoreOf = (row: GroupRow) => (row.games >= GROUP_MINIMUM.games ? percent(row.score) : '–')
  const accuracyOf = (row: GroupRow) => (row.accuracy !== null && row.reviewed >= GROUP_MINIMUM.reviews ? row.accuracy.toFixed(1) : '–')
  return (
    <>
      <div className="scroll-thin overflow-x-auto" tabIndex={0} role="group" aria-label={`Results by ${first.toLowerCase()}`}>
        <table className="stats-table">
          <thead>
            <tr>
              <th>{first}</th>
              <th>Games</th>
              <th className="w-28 max-sm:hidden">Won, drawn, lost</th>
              <th>Score</th>
              <th>Accuracy</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((row) => (
              <tr key={row.key}>
                <td>{row.label}</td>
                <td>{row.games}</td>
                <td className="max-sm:hidden">
                  <ResultBar row={row} thin />
                </td>
                <td>{scoreOf(row)}</td>
                <td>{accuracyOf(row)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {shown.some((row) => scoreOf(row) === '–' || accuracyOf(row) === '–') && (
        <p className="mt-2 text-[0.8125rem] text-muted">A score needs {GROUP_MINIMUM.games} finished games, an accuracy {GROUP_MINIMUM.reviews} reviewed games.</p>
      )}
      {rows.length > limit && (
        <button type="button" className={buttonClass('ghost', 'sm', 'mt-1')} onClick={() => setAll((value) => !value)}>
          {all ? 'Show fewer' : `Show all ${rows.length}`}
        </button>
      )}
    </>
  )
}

/** A figure that can be a dash, with a label above it and a note below. Smaller than Stat, for use in strips. */
export function Figure({ label, value, note, tone, className }: { label: string; value: ReactNode; note?: ReactNode; tone?: 'pos' | 'neg' | 'accent'; className?: string }) {
  return (
    <div className={cx('min-w-0', className)}>
      <dt className="eyebrow">{label}</dt>
      <dd className={cx('stat-num mt-1 text-[1.5rem]', tone === 'pos' && 'text-pos', tone === 'neg' && 'text-neg', tone === 'accent' && 'heat-text')}>{value}</dd>
      {note && <dd className="mt-1 text-[0.8125rem] text-muted">{note}</dd>}
    </div>
  )
}

/** A horizontal meter row: label, track, value. The track is decorative; the value text carries the number. */
export function MeterRow({ label, value, share, color, cols = 'grid-cols-[7rem_minmax(0,1fr)_4.5rem]' }: { label: ReactNode; value: ReactNode; share: number; color: string; cols?: string }) {
  return (
    <li className={cx('grid items-center gap-3 text-sm', cols)}>
      <span className="truncate">{label}</span>
      <span aria-hidden className="h-2 overflow-hidden rounded bg-well">
        <span className="block h-full rounded" style={{ width: `${Math.max(2, Math.min(100, share * 100))}%`, background: color }} />
      </span>
      <span className="text-right whitespace-nowrap text-muted tabular-nums">{value}</span>
    </li>
  )
}
