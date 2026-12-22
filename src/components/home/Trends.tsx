import { useState } from 'react'
import { Link } from 'react-router'
import { DataTable, GroupTable, NotEnough, shortDate } from '@/components/reports/common'
import { TrendChart } from '@/components/reports/TrendChart'
import { Card, Select } from '@/components/ui'
import { SOURCE_LABELS, SPEED_LABELS } from '@/features/chess/library'
import type { AccuracyPoint, GroupRow } from '@/features/stats/aggregate'
import type { RatingHistory } from '@/features/stats/reports'
import { formatDate, plural } from '@/utils'

export const more = 'text-sm font-medium text-accent-text underline underline-offset-4 pointer-coarse:inline-flex pointer-coarse:min-h-[44px] pointer-coarse:items-center'

/** Rating recorded in each imported game, one site and time control at a time. */
export function RatingHistoryCard({ histories }: { histories: RatingHistory[] }) {
  const [chosen, setChosen] = useState('')
  const key = (row: RatingHistory) => `${row.source}|${row.speed}`
  const name = (row: RatingHistory) => `${SOURCE_LABELS[row.source]} ${SPEED_LABELS[row.speed].toLowerCase()}`
  const series = histories.find((row) => key(row) === chosen) ?? histories[0]
  const points = series?.points ?? []
  const latest = points.at(-1)
  return (
    <Card title="Rating history">
      {histories.length > 1 && series && (
        <Select label="Rating series" hideLabel value={key(series)} onChange={(event) => setChosen(event.target.value)} className="mb-2">
          {histories.map((row) => (
            <option key={key(row)} value={key(row)}>
              {name(row)}
            </option>
          ))}
        </Select>
      )}
      {series && latest ? (
        <div data-testid="ratings">
          <p className="text-[0.8125rem] text-muted">
            <span className="stat-num mr-2 text-2xl text-text">{latest.rating}</span>
            {name(series)}, imported, {plural(points.length, 'game')}
          </p>
          {points.length > 1 ? (
            <TrendChart
              height={180}
              points={points.map((point) => ({ title: formatDate(point.at), tick: shortDate(point.at), value: point.rating }))}
              label={`Your ${name(series)} rating in each game`}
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
            <p className="mt-2 text-sm text-muted">A second rated game in this time control draws the line.</p>
          )}
        </div>
      ) : (
        <NotEnough>
          Unavailable. Ratings come only from games imported from Lichess or Chess.com.{' '}
          <Link to="/import" className={more}>
            Import from a site
          </Link>
        </NotEnough>
      )}
    </Card>
  )
}

/** Accuracy of your moves in each game analysed here, with the five-game average. */
export function AccuracyCard({ trend, onOpen }: { trend: AccuracyPoint[]; onOpen: (gameId: string) => void }) {
  return (
    <Card title="Accuracy trend" action={<Link to="/statistics" className={more}>Reports</Link>}>
      {trend.length > 1 ? (
        <>
          <p className="text-[0.8125rem] text-muted">Analysed in FoundyChess by Stockfish, {plural(trend.length, 'game')}. Select a point to open the game.</p>
          <TrendChart
            height={180}
            dots
            domain={[Math.max(0, Math.floor((Math.min(...trend.map((point) => point.accuracy)) - 4) / 10) * 10), 100]}
            format={(value) => value.toFixed(value % 1 ? 1 : 0)}
            points={trend.map((point) => ({ title: formatDate(point.at), sub: `vs ${point.opponent}`, tick: shortDate(point.at), value: point.accuracy, average: point.average }))}
            label="Your accuracy in each analysed game, with the five-game average"
            valueName="accuracy"
            onSelect={(index) => trend[index] && onOpen(trend[index].gameId)}
            table={
              <DataTable head={['Date', 'Opponent', 'Accuracy', '5-game average']}>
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
        </>
      ) : (
        <NotEnough>
          {trend.length ? 'One game analysed so far. A second one draws the trend.' : 'Unavailable until a game of yours is analysed.'}{' '}
          <Link to="/library" className={more}>
            Choose a game
          </Link>
        </NotEnough>
      )}
    </Card>
  )
}

/** Results and accuracy for one way of grouping your games. */
export function PerformanceCard({ title, rows, first, empty, to }: { title: string; rows: GroupRow[]; first: string; empty: string; to: string }) {
  return (
    <Card title={title} action={rows.length ? <Link to={to} className={more} aria-label={`Details: ${title.toLowerCase()}`}>Details</Link> : undefined}>
      {rows.length ? <GroupTable rows={rows} first={first} limit={5} /> : <NotEnough>{empty}</NotEnough>}
    </Card>
  )
}
