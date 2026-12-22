import type { ReactNode } from 'react'
import { PHASE_LABELS } from '@/features/stats/aggregate'
import { TIME_RULES, type Checkpoint, type ControlRow, type ErrorRow, type PhaseTime, type TimeUnit } from '@/features/stats/time'
import { plural } from '@/utils'
import { percent } from '../model'
import { formatSeconds, formatShare } from './scale'

export const valueIn = (unit: TimeUnit, value: number | null) => (value === null ? '–' : unit === 'seconds' ? formatSeconds(value) : formatShare(value))

function Table({ label, head, children }: { label: string; head: ReactNode[]; children: ReactNode }) {
  return (
    <div className="scroll-thin overflow-x-auto" tabIndex={0} role="group" aria-label={label}>
      <table className="stats-table">
        <thead>
          <tr>
            {head.map((title, index) => (
              <th key={index} scope="col">
                {title}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  )
}

/** A number with a thin bar beside it. The bar repeats the number, so it is hidden from screen readers. */
function Bar({ share, color, children }: { share: number | null; color: string; children: ReactNode }) {
  return (
    <span className="flex items-center justify-end gap-2.5">
      <span aria-hidden className="h-1.5 w-16 overflow-hidden rounded-full bg-well max-sm:hidden">
        <span className="block h-full rounded-full" style={{ width: `${Math.min(100, (share ?? 0) * 100)}%`, background: color }} />
      </span>
      <span className="min-w-11">{children}</span>
    </span>
  )
}

export function TimeLeftTable({ rows }: { rows: readonly Checkpoint[] }) {
  return (
    <Table label="Time left by move" head={['After move', 'You', 'Opponent', 'Games']}>
      {rows.map((row) => (
        <tr key={row.move}>
          <td>{row.move}</td>
          <td>
            <Bar share={row.you} color="var(--accent)">
              {percent(row.you)}
            </Bar>
          </td>
          <td>
            <Bar share={row.opponent} color="var(--faint)">
              {percent(row.opponent)}
            </Bar>
          </td>
          <td className="text-muted">{row.games}</td>
        </tr>
      ))}
    </Table>
  )
}

export function PhaseTable({ rows, unit }: { rows: readonly PhaseTime[]; unit: TimeUnit }) {
  return (
    <Table label="Time by phase" head={['Phase', 'Share of time', 'Median per move', 'Moves']}>
      {rows.map((row) => (
        <tr key={row.phase}>
          <td>{PHASE_LABELS[row.phase]}</td>
          <td>
            <Bar share={row.share} color="var(--accent)">
              {percent(row.share)}
            </Bar>
          </td>
          <td>{valueIn(unit, row.median)}</td>
          <td className="text-muted">{row.moves}</td>
        </tr>
      ))}
    </Table>
  )
}

export function ErrorTable({ label, first, rows }: { label: string; first: string; rows: readonly (ErrorRow & { key: string; name: ReactNode })[] }) {
  const worst = Math.max(...rows.map((row) => row.rate ?? 0), 0.01)
  return (
    <Table label={label} head={[first, 'Error rate', 'Errors', 'Choices', 'Moves']}>
      {rows.map((row) => (
        <tr key={row.key}>
          <td>{row.name}</td>
          <td>
            <Bar share={row.rate === null ? null : row.rate / worst} color="var(--neg)">
              {row.rate === null ? <span title={`Needs ${TIME_RULES.minMoves} reviewed choices`}>–</span> : formatShare(row.rate)}
            </Bar>
          </td>
          <td>{row.errors}</td>
          <td>{row.judged}</td>
          <td className="text-muted">{row.moves}</td>
        </tr>
      ))}
    </Table>
  )
}

export function ControlTable({ rows }: { rows: readonly ControlRow[] }) {
  return (
    <Table label="Results by time control" head={['Time control', 'Games', 'Median per move', 'Left at move 20 (games)', 'Opponent left', 'In time trouble', 'Score', 'Lost on time']}>
      {rows.map((row) => (
        <tr key={row.key}>
          <td>{row.label}</td>
          <td>{row.games}</td>
          <td>{valueIn('seconds', row.median)}</td>
          <td>
            {percent(row.left.you)} <span className="text-muted">({row.left.games})</span>
          </td>
          <td>{percent(row.left.opponent)}</td>
          <td>{percent(row.trouble.share)}</td>
          <td>{percent(row.results.score)}</td>
          <td title={row.forfeits.tagged ? `Of ${plural(row.forfeits.tagged, 'game')} whose PGN says how they ended` : undefined}>{row.forfeits.tagged ? row.forfeits.lost : '–'}</td>
        </tr>
      ))}
    </Table>
  )
}
