import { Link } from 'react-router'
import { Segmented } from '@/components/ui'
import { SOURCE_LABELS, SPEED_LABELS } from '@/features/chess/library'
import { cx, plural } from '@/utils'
import { MIN_COMPARED, PERIODS, type Form, type Measured, type Period, type Pool } from './form'

const link = 'font-medium text-accent-text underline underline-offset-4'

const asPercent = (value: number | null) => (value === null ? '–' : `${Math.round(value * 100)}%`)
const asAccuracy = (value: number | null) => (value === null ? '–' : value.toFixed(1))

/** The sign says the direction, so the colour is never the only sign of it. */
function Change({ value, digits = 0, unit = '' }: { value: number | null; digits?: number; unit?: string }) {
  if (value === null) return null
  const size = Math.abs(value).toFixed(digits)
  if (Number(size) === 0) return <span className="text-[0.8125rem] text-muted">no change</span>
  return (
    <span className={cx('text-[0.8125rem] font-semibold tabular-nums', value > 0 ? 'text-pos' : 'text-neg')}>
      {value > 0 ? '+' : '−'}
      {size}
      {unit}
    </span>
  )
}

function Row({ label, now, before, all, format, change, sample, of }: { label: string; now: Measured; before: Measured; all: Measured; format: (value: number | null) => string; change: React.ReactNode; sample: string; of: string }) {
  return (
    <tr className="border-t border-line align-baseline">
      <th scope="row" className="py-2.5 pr-3 pl-4 text-left text-sm font-medium">
        {label}
      </th>
      {[now, before, all].map((cell, index) => (
        <td key={index} className="py-2.5 pr-3 last:pr-4">
          <span className="flex flex-wrap items-baseline gap-x-2">
            <span className={cx('stat-num', index === 0 ? 'text-2xl' : 'text-base')}>{format(cell.value)}</span>
            {index === 0 && change}
          </span>
          <span className="block text-[0.75rem] text-muted">{cell.games ? plural(cell.games, sample) : `no ${of}`}</span>
        </td>
      ))}
    </tr>
  )
}

/** How the player is doing: the chosen period against the one before, and rating by pool. */
export function Summary({
  form,
  pools,
  period,
  onPeriod,
  sources,
  unassigned,
  unassignedId,
  level,
  solved,
}: {
  form: Form
  pools: Pool[]
  period: Period
  onPeriod: (period: Period) => void
  /** Where the counted games came from, in words. */
  sources: string
  unassigned: number
  /** The newest of those, to open and choose the side in. */
  unassignedId?: string
  level: number | null
  solved: number
}) {
  const scoreOf = (span: Form['now']): Measured => ({ value: span.results.score, games: span.results.games })
  const short = (form.now.results.games > 0 || form.before.results.games > 0) && form.scoreChange === null
  return (
    <section aria-label="Performance" data-testid="performance" className="panel flex flex-col overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2">
        <h2 className="text-base font-semibold">How you are doing</h2>
        <Segmented label="Period" value={period} options={PERIODS.map((value) => ({ value, label: `${value} days` }))} onChange={onPeriod} />
      </div>
      <div className="grid border-t border-line lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <table className="h-fit w-full table-fixed text-left">
          <thead>
            <tr className="text-[0.75rem] text-muted">
              <th className="w-[24%] py-2 pr-3 pl-4 font-medium">
                <span className="sr-only">Measure</span>
              </th>
              <th className="py-2 pr-3 font-medium">Last {period} days</th>
              <th className="py-2 pr-3 font-medium">{period} days before</th>
              <th className="py-2 pr-4 font-medium">All games</th>
            </tr>
          </thead>
          <tbody>
            <Row label="Score" now={scoreOf(form.now)} before={scoreOf(form.before)} all={scoreOf(form.all)} format={asPercent} sample="game" of="games" change={<Change value={form.scoreChange === null ? null : form.scoreChange * 100} unit=" pts" />} />
            <Row label="Accuracy" now={form.now.accuracy} before={form.before.accuracy} all={form.all.accuracy} format={asAccuracy} sample="reviewed game" of="reviewed games" change={<Change value={form.accuracyChange} digits={1} />} />
          </tbody>
        </table>
        <div className="border-line max-lg:border-t lg:border-l">
          <p className="px-4 pt-2 text-[0.75rem] font-medium text-muted">Rating by pool</p>
          {pools.length > 0 ? (
            <ul data-testid="rating-pools" className="scroll-thin max-h-40 overflow-y-auto px-4 pb-1.5" tabIndex={pools.length > 5 ? 0 : undefined}>
              {pools.map((pool) => (
                <li key={`${pool.source}|${pool.speed}`} className="grid grid-cols-[minmax(0,1fr)_auto_4.5rem] items-baseline gap-x-3 border-b border-line py-1 text-[0.8125rem] last:border-0">
                  <span className="truncate">
                    {SOURCE_LABELS[pool.source]} {SPEED_LABELS[pool.speed].toLowerCase()} <span className="text-muted">{plural(pool.games, 'game')}</span>
                  </span>
                  <span className="stat-num text-base">{pool.rating}</span>
                  <span className="text-right">{pool.change === null ? <span className="text-muted">{pool.recent ? 'new' : 'not played'}</span> : <Change value={pool.change} />}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="px-4 py-2 text-[0.8125rem] text-muted">No rated game from Lichess or Chess.com is saved.</p>
          )}
        </div>
      </div>
      <div className="space-y-0.5 border-t border-line px-4 py-2 text-[0.75rem] text-muted">
        <p>
          {level === null ? 'No puzzle solved here yet.' : `Puzzle level ${level}, ${plural(solved, 'puzzle')} solved here.`}
          {sources && ` Games counted: ${sources}.`}
          {short && ` A change is shown once both periods hold ${MIN_COMPARED} games.`}
          {form.undated > 0 && ` ${plural(form.undated, 'game has', 'games have')} no date and ${form.undated === 1 ? 'counts' : 'count'} only under all games.`}
        </p>
        {unassigned > 0 && (
          <p>
            {plural(unassigned, 'game is', 'games are')} left out because your side is not known.{' '}
            <Link to={`/analysis?game=${encodeURIComponent(unassignedId ?? '')}`} className={link}>
              Choose your side in the latest
            </Link>
          </p>
        )}
      </div>
    </section>
  )
}
