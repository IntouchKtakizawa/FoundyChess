import { useMemo } from 'react'
import { Button, Card } from '@/components/ui'
import { SOURCE_LABELS, SPEED_LABELS } from '@/features/chess/library'
import { ownGames } from '@/features/stats/aggregate'
import { previousPeriod, toStatsFilter, type ReportFilter } from '@/features/stats/filters'
import { compareMeasures, periodStats, PROGRESS_MINIMUM, type Measure, type Verdict } from '@/features/stats/progress'
import type { GameSource, Speed, StoredGame } from '@/types'
import { cx, formatDate } from '@/utils'
import { Method, NotEnough, signed, TableBox } from './common'
import type { Data } from './model'

const VERDICTS: Record<Verdict, { text: string; tone: string }> = {
  better: { text: 'Better', tone: 'text-pos font-semibold' },
  worse: { text: 'Worse', tone: 'text-neg font-semibold' },
  higher: { text: 'Higher', tone: 'font-semibold' },
  lower: { text: 'Lower', tone: 'font-semibold' },
  chance: { text: 'Within chance', tone: 'text-muted' },
  few: { text: 'Too few games', tone: 'text-muted' },
}

function Cell({ measure, show, unit }: { measure: Measure; show: (value: number) => string; unit: string }) {
  return (
    <td>
      {measure.value === null || !measure.enough ? '–' : show(measure.value)}
      <span className="block text-[0.75rem] text-muted">
        {measure.sample.toLocaleString('en')} {unit}
      </span>
    </td>
  )
}

/** The chosen period against the one of equal length before it, with every other filter unchanged. */
export function PeriodComparison({ games, data, filter, now, onFilter }: { games: readonly StoredGame[]; data: Data; filter: ReportFilter; now: number; onFilter: (filter: ReportFilter) => void }) {
  // All time has nothing before it, so the last 90 days are compared, and the heading says so.
  const chosen = useMemo<ReportFilter>(() => (filter.period === 0 ? { ...filter, period: 90 } : filter), [filter])
  const rows = useMemo(() => {
    const before = previousPeriod(chosen, now)
    if (!before) return null
    const selection = toStatsFilter(chosen, now)
    return {
      before,
      current: periodStats(ownGames(games, selection), data.map),
      previous: periodStats(ownGames(games, { ...selection, from: before.from, to: before.to }), data.map),
    }
  }, [chosen, data.map, games, now])

  if (!rows) {
    return (
      <Card title="Against the period before">
        <NotEnough>A custom period needs a start date that is not after its end. It is then compared with the period of equal length before it.</NotEnough>
        <Button className="mt-3" onClick={() => onFilter({ ...filter, period: 90, from: '', to: '' })}>
          Compare the last 90 days
        </Button>
      </Card>
    )
  }

  const { before, current, previous } = rows
  const percent = (value: number) => `${(value * 100).toFixed(1)}%`
  const lines: { label: string; key: 'score' | 'accuracy' | 'errors' | 'gap'; good?: 'up' | 'down'; show: (value: number) => string; delta: (value: number) => string; unit: string }[] = [
    { label: 'Score', key: 'score', good: 'up', show: percent, delta: (value) => `${signed(value * 100, 1)} pts`, unit: 'finished' },
    { label: 'Accuracy', key: 'accuracy', good: 'up', show: (value) => value.toFixed(1), delta: (value) => signed(value, 1), unit: 'reviewed' },
    { label: 'Errors per 100 moves', key: 'errors', good: 'down', show: (value) => value.toFixed(1), delta: (value) => signed(value, 1), unit: 'moves' },
    { label: 'Opponent minus you, rating', key: 'gap', show: (value) => signed(value), delta: (value) => signed(value), unit: 'games' },
  ]
  // An average of opponents' ratings means something only inside one pool, and the same pool both times.
  const pool = current.opponent && previous.opponent && current.opponent.pool === previous.opponent.pool ? current.opponent.pool.split('|') : null
  const enough = current.gap.enough && previous.gap.enough
  return (
    <Card title={filter.period === 0 ? 'Last 90 days against the 90 before' : 'Against the period before'}>
      <TableBox label="This period against the one before">
        <thead>
          <tr>
            <th className="align-bottom">Measure</th>
            <th>
              Before
              <span className="block font-normal">
                {formatDate(before.from)} to {formatDate(before.to)}
              </span>
            </th>
            <th className="align-bottom">This period</th>
            <th className="align-bottom">Change</th>
            <th className="align-bottom">Reading</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>Games</td>
            <td>{previous.games}</td>
            <td>{current.games}</td>
            <td>{signed(current.games - previous.games)}</td>
            <td />
          </tr>
          {lines.map((line) => {
            const { change, verdict } = compareMeasures(current[line.key], previous[line.key], line.good)
            return (
              <tr key={line.key}>
                <td>{line.label}</td>
                <Cell measure={previous[line.key]} show={line.show} unit={line.unit} />
                <Cell measure={current[line.key]} show={line.show} unit={line.unit} />
                <td>{change === null || verdict === 'few' ? '–' : line.delta(change)}</td>
                <td className={cx(VERDICTS[verdict].tone)}>{VERDICTS[verdict].text}</td>
              </tr>
            )
          })}
          {pool && enough && (
            <tr>
              <td>
                Average opponent, {SOURCE_LABELS[pool[0] as GameSource]} {SPEED_LABELS[pool[1] as Speed].toLowerCase()}
              </td>
              <td>{Math.round(previous.opponent!.value)}</td>
              <td>{Math.round(current.opponent!.value)}</td>
              <td>{signed(current.opponent!.value - previous.opponent!.value)}</td>
              <td />
            </tr>
          )}
        </tbody>
      </TableBox>
      {filter.period === 0 && <p className="mt-2 text-[0.8125rem] text-muted">All time has no earlier period. Choose another period above to compare that one.</p>}
      <Method>
        <p>
          Both periods use the same filters and have the same length. A value needs at least {PROGRESS_MINIMUM.games} finished games for the score, {PROGRESS_MINIMUM.reviews} reviewed games for accuracy, and {PROGRESS_MINIMUM.moves} of your reviewed moves
          from {PROGRESS_MINIMUM.reviews} games for errors.
        </p>
        <p>“Within chance” means the change is smaller than 1.96 standard errors, a size that luck alone produces in about 19 of 20 such comparisons. A real change does not say what caused it.</p>
        <p>Errors are inaccuracies, mistakes, missed opportunities and blunders. {!pool && 'An average opponent rating is shown only when the games come from one site and one time control. Filter by both to see it.'}</p>
      </Method>
    </Card>
  )
}
