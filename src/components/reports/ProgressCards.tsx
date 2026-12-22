import { useMemo, useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { Card, Segmented, Select } from '@/components/ui'
import { SOURCE_LABELS, SPEED_LABELS } from '@/features/chess/library'
import { accuracyTrend } from '@/features/stats/aggregate'
import { ratingSummary } from '@/features/stats/progress'
import type { RatingHistory } from '@/features/stats/reports'
import { formatDate, plural } from '@/utils'
import { DataTable, Facts, NotEnough, shortDate, signed, TableBox, textLink, toneOf } from './common'
import type { Data } from './model'
import { TrendChart, type TrendPoint } from './TrendChart'

const poolKey = (row: RatingHistory) => `${row.source}|${row.speed}`
const poolName = (row: RatingHistory) => `${SOURCE_LABELS[row.source]} ${SPEED_LABELS[row.speed].toLowerCase()}`

/** Rating in each game of one pool. A site and a time control make a pool; pools are chosen, never joined. */
export function RatingCard({ histories, height, action }: { histories: RatingHistory[]; height?: number; action?: ReactNode }) {
  const [chosen, setChosen] = useState('')
  const series = histories.find((row) => poolKey(row) === chosen) ?? histories[0]
  const summary = series && ratingSummary(series.points)
  if (!series || !summary) {
    return (
      <Card title="Rating" action={action}>
        <NotEnough>
          Unavailable: no game in this selection carries your rating from Lichess or Chess.com.{' '}
          <Link to="/import" className={textLink}>
            Import games
          </Link>
        </NotEnough>
      </Card>
    )
  }
  const { points } = series
  const chart: TrendPoint[] = points.map((p, i) => ({ title: formatDate(p.at), sub: `Game ${i + 1} of ${points.length}`, tick: shortDate(p.at), at: p.at, value: p.rating }))
  return (
    <Card
      title="Rating"
      action={
        <div className="flex items-center gap-3">
          {histories.length > 1 ? (
            <Select label="Rating pool" hideLabel value={poolKey(series)} onChange={(event) => setChosen(event.target.value)}>
              {histories.map((row) => (
                <option key={poolKey(row)} value={poolKey(row)}>
                  {poolName(row)}, {row.points.length}
                </option>
              ))}
            </Select>
          ) : (
            <span className="text-[0.8125rem] text-muted">{poolName(series)}</span>
          )}
          {action}
        </div>
      }
    >
      <Facts
        className="mb-3"
        items={[
          { label: 'Latest', value: summary.latest },
          { label: 'Change', value: signed(summary.change), tone: summary.change > 0 ? 'pos' : summary.change < 0 ? 'neg' : undefined },
          { label: 'Peak', value: summary.high.rating, note: shortDate(summary.high.at) },
          { label: 'Low', value: summary.low.rating, note: shortDate(summary.low.at) },
          { label: 'Range', value: summary.high.rating - summary.low.rating },
          { label: 'Games', value: summary.games },
        ]}
      />
      {points.length > 1 ? (
        <TrendChart
          points={chart}
          height={height}
          label={`Your ${poolName(series)} rating in each game`}
          valueName="rating"
          table={
            <DataTable head={['Date', 'Rating']}>
              {points.map((point) => (
                <tr key={point.gameId}>
                  <td>{formatDate(point.at)}</td>
                  <td>{point.rating}</td>
                </tr>
              ))}
            </DataTable>
          }
        />
      ) : (
        <NotEnough>A second game in this pool draws the line.</NotEnough>
      )}
    </Card>
  )
}

/** Every pool side by side in rows. The rows cannot be compared with each other, and the note says so. */
export function RatingPools({ histories }: { histories: RatingHistory[] }) {
  return (
    <>
      <TableBox label="Rating by site and time control">
        <thead>
          <tr>
            {['Pool', 'Games', 'First', 'Latest', 'Change', 'Peak', 'Low'].map((title) => (
              <th key={title} className={title === 'First' || title === 'Low' ? 'max-sm:hidden' : undefined}>
                {title}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {histories.map((row) => {
            const summary = ratingSummary(row.points)!
            return (
              <tr key={poolKey(row)}>
                <td>{poolName(row)}</td>
                <td>{summary.games}</td>
                <td className="max-sm:hidden">{summary.first}</td>
                <td>{summary.latest}</td>
                <td className={toneOf(summary.change)}>{signed(summary.change)}</td>
                <td>{summary.high.rating}</td>
                <td className="max-sm:hidden">{summary.low.rating}</td>
              </tr>
            )
          })}
        </tbody>
      </TableBox>
      <p className="mt-2 text-[0.8125rem] text-muted">As each site wrote them into your games. Every site and time control is its own scale, so compare a row only with itself.</p>
    </>
  )
}

const WINDOWS = [
  { value: 5, label: '5' },
  { value: 10, label: '10' },
  { value: 20, label: '20' },
]

/** Accuracy per reviewed game with a rolling mean. */
export function AccuracyCard({ data, onOpen, height, action, choose }: { data: Data; onOpen: (id: string) => void; height?: number; action?: ReactNode; choose?: boolean }) {
  const [size, setSize] = useState(choose ? 10 : 5)
  // Undated games have no place in the order, so they must not enter the rolling mean either.
  const trend = useMemo(() => accuracyTrend(data.own.filter((game) => game.playedAt !== 0 && Number.isFinite(game.playedAt)), data.map, size), [data, size])
  const undated = data.trend.length - trend.length
  if (trend.length < 2) {
    return (
      <Card title="Accuracy" action={action}>
        <NotEnough>
          {undated ? `${plural(undated, 'reviewed game has', 'reviewed games have')} no known date. ` : ''}Two reviewed games with a date draw this chart.{' '}
          <Link to="/library" className={textLink}>
            Choose a game to review
          </Link>
        </NotEnough>
      </Card>
    )
  }
  const best = trend.reduce((a, b) => (b.accuracy > a.accuracy ? b : a))
  const worst = trend.reduce((a, b) => (b.accuracy < a.accuracy ? b : a))
  const mean = `${size}-game average`
  return (
    <Card
      title="Accuracy"
      action={
        <div className="flex items-center gap-3">
          {choose && (
            <div className="flex items-center gap-2 text-[0.8125rem] text-muted">
              <span aria-hidden>Average of</span>
              <Segmented label="Games in the rolling average" value={size} onChange={setSize} options={WINDOWS} />
            </div>
          )}
          {action}
        </div>
      }
    >
      <Facts
        className="mb-3"
        items={[
          { label: trend.length < size ? `Average of all ${trend.length}` : `Last ${size} games`, value: trend.at(-1)!.average.toFixed(1) },
          { label: `Mean of ${plural(data.trend.length, 'game')}`, value: data.accuracy === null ? '–' : data.accuracy.toFixed(1) },
          { label: 'Best', value: best.accuracy.toFixed(1), note: shortDate(best.at) },
          { label: 'Lowest', value: worst.accuracy.toFixed(1), note: shortDate(worst.at) },
        ]}
      />
      <TrendChart
        points={trend.map((p) => ({ title: formatDate(p.at), sub: `vs ${p.opponent}`, tick: shortDate(p.at), at: p.at, value: p.accuracy, average: p.average }))}
        dots
        height={height}
        averageName={mean}
        domain={[Math.max(0, Math.floor((worst.accuracy - 4) / 10) * 10), 100]}
        format={(n) => n.toFixed(n % 1 ? 1 : 0)}
        label={`Your accuracy in each reviewed game, with the ${mean}`}
        valueName="accuracy"
        onSelect={(index) => trend[index] && onOpen(trend[index].gameId)}
        table={
          <DataTable head={['Date', 'Opponent', 'Accuracy', mean]}>
            {trend.map((point) => (
              <tr key={point.gameId}>
                <td>{formatDate(point.at)}</td>
                <td>{point.opponent}</td>
                <td>{point.accuracy.toFixed(1)}</td>
                <td>{point.average.toFixed(1)}</td>
              </tr>
            ))}
          </DataTable>
        }
      />
      <p className="mt-1 text-[0.8125rem] text-muted">
        Dots are games, the line is the {mean}. Select a dot to open its game.{undated > 0 && ` ${plural(undated, 'game')} without a date ${undated === 1 ? 'is' : 'are'} not drawn.`}
      </p>
    </Card>
  )
}

export function PuzzleLevelCard({ data }: { data: Data }) {
  const { puzzles } = data
  if (puzzles.length < 2) {
    return (
      <Card title="Puzzle level">
        <NotEnough>
          Two first tries draw this line.{' '}
          <Link to="/puzzles" className={textLink}>
            Solve puzzles
          </Link>
        </NotEnough>
      </Card>
    )
  }
  const first = puzzles[0]!.level
  const last = puzzles[puzzles.length - 1]!.level
  return (
    <Card title="Puzzle level">
      <Facts
        className="mb-3"
        items={[
          { label: 'Latest', value: last },
          { label: 'Change', value: signed(last - first), tone: last > first ? 'pos' : last < first ? 'neg' : undefined },
          { label: 'Solved first try', value: `${data.solved} of ${puzzles.length}` },
        ]}
      />
      <TrendChart
        points={puzzles.map((p) => ({ title: formatDate(p.at), sub: `Puzzle ${p.index}, rated ${p.rating}`, tick: shortDate(p.at), value: p.level }))}
        label="Line chart of your puzzle level after each first try"
        valueName="level"
        table={
          <DataTable head={['Date', 'Puzzle rating', 'Level after']}>
            {puzzles.map((point) => (
              <tr key={point.index}>
                <td>{formatDate(point.at)}</td>
                <td>{point.rating}</td>
                <td>{point.level}</td>
              </tr>
            ))}
          </DataTable>
        }
      />
      <p className="mt-1 text-[0.8125rem] text-muted">The level is a FoundyChess practice number, not an official rating.</p>
    </Card>
  )
}
