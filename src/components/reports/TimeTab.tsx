import { useMemo, useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { buttonClass, Card, Select, Skeleton } from '@/components/ui'
import { EmptyArt } from '@/components/ui/ChessArt'
import {
  byControl,
  clocked,
  controlKey,
  controlOptions,
  errorsByPace,
  errorsByTimeLeft,
  forfeits,
  ownClock,
  paceLimits,
  parseControl,
  quantile,
  TIME_RULES,
  timeByMove,
  timeByPhase,
  timeLeft,
  timeTrouble,
  type ClockStatus,
  type GameClocks,
  type TimeUnit,
} from '@/features/stats/time'
import { plural } from '@/utils'
import { DataTable, NotEnough } from './common'
import { percent, type Data } from './model'
import { MoveChart } from './time/MoveChart'
import { axisFromZero, formatSeconds, formatShare } from './time/scale'
import { ControlTable, ErrorTable, PhaseTable, TimeLeftTable, valueIn } from './time/TimeTables'
import { useGameClocks } from './time/useGameClocks'

const ALL = 'all'

const REASONS: Record<Exclude<ClockStatus, 'ok'>, string> = {
  none: 'without clock times',
  control: 'without a usable time control (untimed or correspondence)',
  mismatch: 'whose clocks do not fit the time control',
  unreadable: 'with an unreadable PGN',
}

/** "3 without clock times, 1 with an unreadable PGN", or an empty string. */
function leftOut(clocks: readonly GameClocks[]): string {
  return (Object.keys(REASONS) as (keyof typeof REASONS)[])
    .map((status) => [clocks.filter((item) => item.status === status).length, REASONS[status]] as const)
    .filter(([count]) => count)
    .map(([count, reason]) => `${count} ${reason}`)
    .join(', ')
}

function Fact({ label, value, note }: { label: string; value: string; note: ReactNode }) {
  return (
    <div className="min-w-0 px-4 py-3 first:pl-0 max-lg:px-0">
      <dt className="text-[0.8125rem] text-muted">{label}</dt>
      <dd className="stat-num mt-1 text-xl">{value}</dd>
      <dd className="mt-0.5 text-[0.75rem] text-faint">{note}</dd>
    </div>
  )
}

function TimeSkeleton({ done, total }: { done: number; total: number }) {
  return (
    <div role="status" className="space-y-4">
      <p className="text-sm text-muted">
        Reading clock times, {done} of {plural(total, 'game')}
      </p>
      <Skeleton className="h-20" />
      <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <Skeleton className="h-80" />
        <Skeleton className="h-80" />
      </div>
    </div>
  )
}

export function TimeTab({ data }: { data: Data }) {
  const { clocks, done } = useGameClocks(data.own)
  if (!clocks) return <TimeSkeleton done={done} total={data.own.length} />
  if (!clocked(clocks).length) {
    return (
      <Card>
        <div className="flex flex-wrap items-center gap-x-8 gap-y-3">
          <EmptyArt kind="reports" />
          <div className="max-w-xl">
            <NotEnough>
              None of the {plural(clocks.length, 'game')} in this selection has clock times that can be used{leftOut(clocks) && `: ${leftOut(clocks)}`}. Lichess and Chess.com imports carry them; PGN files only when they contain clock comments. This
              report is unavailable, not zero.
            </NotEnough>
            <Link to="/import" className={buttonClass('primary', 'md', 'mt-3')}>
              Import games
            </Link>
          </div>
        </div>
      </Card>
    )
  }
  return <TimeReport clocks={clocks} reviews={data.map} />
}

function TimeReport({ clocks, reviews }: { clocks: GameClocks[]; reviews: Data['map'] }) {
  const options = useMemo(() => controlOptions(clocks), [clocks])
  const [wanted, setWanted] = useState<string | null>(null)
  const control = wanted === ALL || options.some((option) => option.key === wanted) ? wanted! : options[0]!.key
  const unit: TimeUnit = control === ALL ? 'share' : 'seconds'
  const report = useMemo(() => {
    const list = clocked(clocks).filter((item) => control === ALL || controlKey(item.game.timeControl) === control)
    const spent = list.flatMap((item) => {
      const own = ownClock(item)!
      return own.moves.flatMap((move) => (move.spent === null ? [] : [unit === 'seconds' ? move.spent : move.spent / own.start]))
    })
    return {
      games: list.length,
      moves: spent.length,
      median: list.length >= TIME_RULES.minGames ? quantile(spent, 0.5) : null,
      byMove: timeByMove(list, unit),
      left: timeLeft(list),
      phases: timeByPhase(list, unit),
      pace: errorsByPace(list, reviews),
      bands: errorsByTimeLeft(list, reviews),
      trouble: timeTrouble(list),
      forfeits: forfeits(list),
    }
  }, [clocks, control, reviews, unit])
  const controls = useMemo(() => byControl(clocks), [clocks])

  const stage = parseControl(control)?.[0]
  const limits = stage ? paceLimits({ start: stage.seconds, increment: stage.increment }, stage.moves ?? undefined) : null
  const { trouble, forfeits: ends } = report
  const paceNames = {
    quick: `Quick${limits ? `, up to ${formatSeconds(limits.quick)}` : ''}`,
    normal: 'In between',
    long: `Long think${limits ? `, from ${formatSeconds(limits.long)}` : ''}`,
  }
  const missing = leftOut(clocks)

  return (
    <>
      <section aria-label="Time summary" className="panel p-4 sm:p-5">
        <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3 border-b border-line pb-3">
          <Select label="Show" value={control} onChange={(event) => setWanted(event.target.value)} className="w-full sm:w-72">
            {options.map((option) => (
              <option key={option.key} value={option.key}>
                {option.label} ({plural(option.games, 'game')})
              </option>
            ))}
            {options.length > 1 && <option value={ALL}>All, as % of starting time</option>}
          </Select>
          <p className="max-w-xl text-[0.8125rem] text-muted">
            {unit === 'seconds' ? 'Seconds are never mixed across time controls.' : 'Time is shown as a share of each game\'s starting time, so that different time controls can be counted together.'}
            {missing && ` Left out: ${missing}.`}
          </p>
        </div>
        <dl className="grid grid-cols-2 gap-x-6 lg:grid-cols-5 lg:gap-x-0 lg:divide-x lg:divide-line">
          <Fact label="Median per move" value={valueIn(unit, report.median)} note={`${plural(report.moves, 'move')} in ${plural(report.games, 'game')}`} />
          <Fact label="Games in time trouble" value={percent(trouble.share)} note={`${trouble.trouble} of ${trouble.games}`} />
          <Fact label="Score in time trouble" value={percent(trouble.with.score)} note={plural(trouble.with.games, 'finished game')} />
          <Fact label="Score otherwise" value={percent(trouble.without.score)} note={plural(trouble.without.games, 'finished game')} />
          <Fact label="Lost on time" value={ends.tagged ? String(ends.lost) : '–'} note={ends.tagged ? `${ends.won} won on time, ${plural(ends.tagged, 'game')} with an ending tag` : 'No PGN says how the game ended'} />
        </dl>
      </section>

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1.9fr)_minmax(0,1fr)]">
        <Card title="Time per move">
          <TimePerMove rows={report.byMove} unit={unit} />
        </Card>
        <div className="space-y-4">
          <Card title="Time left">
            <TimeLeftTable rows={report.left} />
            <p className="mt-2.5 text-[0.75rem] text-faint">Median share of the starting time, over games where both clocks are known.</p>
          </Card>
          <Card title="Time by phase">
            <PhaseTable rows={report.phases} unit={unit} />
          </Card>
        </div>
      </div>

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
        <Card title="Serious errors by time spent">
          <ErrorTable label="Errors by time spent" first="Time spent" rows={report.pace.map((row) => ({ ...row, key: row.pace, name: paceNames[row.pace] }))} />
        </Card>
        <Card title="Serious errors by time left">
          <ErrorTable label="Errors by time left" first="Clock before the move" rows={report.bands.map((row) => ({ ...row, key: row.id, name: row.label }))} />
        </Card>
      </div>
      <p className="text-[0.8125rem] text-muted">
        These rates show what went together in your games, not what caused it: hard positions take longer and also lead to more errors.
        {report.pace.every((row) => !row.judged) && ' Review some of these games to see error rates.'}
      </p>

      {options.length > 1 && (
        <Card title="By time control">
          <ControlTable rows={controls} />
        </Card>
      )}

      <details className="text-sm text-muted">
        <summary className="w-fit cursor-pointer py-2 font-medium text-text">How this is measured</summary>
        <ul className="max-w-3xl list-disc space-y-1.5 pl-5">
          <li>Time spent is the drop of your own clock plus the increment, from the clock comments in the PGN. Your first move is not counted, because sites start the clocks differently.</li>
          <li>A move is left out when the clock before or after it is missing, or when time was added during the game.</li>
          <li>
            Quick moves take up to half of the average time available per move (starting time over {TIME_RULES.gameMoves} moves, plus the increment), or up to {TIME_RULES.quickFloor} second, whichever is more. Long thinks take {TIME_RULES.long} times the average or more.
          </li>
          <li>Serious errors are mistakes, missed opportunities and blunders from your reviews. Choices are reviewed moves outside known theory with more than one legal move.</li>
          <li>Time trouble means your clock fell under {percent(TIME_RULES.trouble)} of the starting time, or you lost on time.</li>
          <li>
            Medians and scores need {TIME_RULES.minGames} games and error rates {TIME_RULES.minMoves} choices. A dash means there are fewer.
          </li>
        </ul>
      </details>
    </>
  )
}

function TimePerMove({ rows, unit }: { rows: ReturnType<typeof timeByMove>; unit: TimeUnit }) {
  const line = rows.slice(0, TIME_RULES.lastMove)
  const later = rows[TIME_RULES.lastMove]!
  if (!rows.some((row) => row.median !== null)) return <NotEnough>No move number was reached with a known clock in {TIME_RULES.minGames} games. Choose another time control or import more games.</NotEnough>
  const { max, ticks } = axisFromZero(Math.max(...line.map((row) => row.high ?? 0)))
  const format = unit === 'seconds' ? formatSeconds : formatShare
  return (
    <div data-testid="time-per-move">
      <MoveChart
        label={`Median time per move, moves 1 to ${TIME_RULES.lastMove}`}
        count={line.length}
        ticks={[0, 9, 19, 29, 39].map((at) => ({ at, text: String(at + 1) }))}
        titleAt={(index) => `Move ${index + 1}, ${plural(line[index]!.games, 'game')}`}
        series={[{ id: 'median', name: 'Median', values: line.map((row) => row.median), color: 'var(--accent-text)' }]}
        band={{ name: 'Middle half of your moves', low: line.map((row) => row.low), high: line.map((row) => row.high) }}
        max={max}
        yTicks={ticks}
        format={format}
        axis="Move number"
        height={290}
        table={
          <DataTable head={['Move', 'Median', 'Middle half', 'Games']}>
            {rows
              .filter((row) => row.games)
              .map((row) => (
                <tr key={row.move}>
                  <td>{row.move > TIME_RULES.lastMove ? `After ${TIME_RULES.lastMove}` : row.move}</td>
                  <td>{row.median === null ? '–' : format(row.median)}</td>
                  <td>{row.low === null ? '–' : `${format(row.low)} to ${format(row.high!)}`}</td>
                  <td>{row.games}</td>
                </tr>
              ))}
          </DataTable>
        }
      />
      <p className="mt-1 text-[0.8125rem] text-muted">
        After move {TIME_RULES.lastMove}: {later.median === null ? `not enough games (${later.games})` : `median ${format(later.median)}, middle half ${format(later.low!)} to ${format(later.high!)}, from ${plural(later.moves, 'move')} in ${plural(later.games, 'game')}`}.
        Move numbers reached in fewer than {TIME_RULES.minGames} games are left blank.
      </p>
    </div>
  )
}
