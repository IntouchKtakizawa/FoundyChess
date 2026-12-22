import { EmptyArt } from '@/components/ui/ChessArt'
import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react'
import { Card } from '@/components/ui'
import { SOURCE_LABELS, SPEED_LABELS } from '@/features/chess/library'
import { formatDate } from '@/utils'
import { DataTable, NotEnough, shortDate } from './common'
import type { Data } from './model'
import { TrendChart, type TrendPoint } from './TrendChart'


function Delta({ value, unit = '' }: { value: number; unit?: string }) {
  const Icon = value > 0 ? ArrowUpRight : value < 0 ? ArrowDownRight : Minus
  const tone = value > 0 ? 'text-pos' : value < 0 ? 'text-neg' : 'text-muted'
  return (
    <span className={`inline-flex items-center gap-0.5 font-semibold tabular-nums ${tone}`}>
      <Icon size={16} aria-hidden />
      {value > 0 ? '+' : value < 0 ? '−' : ''}
      {Math.abs(Math.round(value * 10) / 10)}
      {unit}
    </span>
  )
}

/** A figure on the left, a short line of context on the right. Sits above a chart. */
function Headline({ value, caption, children }: { value: string; caption: string; children?: React.ReactNode }) {
  return (
    <div className="mb-3 flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
      <div>
        <p className="stat-num heat-text text-[2.5rem]">{value}</p>
        <p className="eyebrow mt-1.5">{caption}</p>
      </div>
      <div className="flex flex-wrap gap-x-5 gap-y-1 text-sm text-muted">{children}</div>
    </div>
  )
}

export function RatingCard({ data }: { data: Data }) {
  const { points, speed, source } = data.series
  // Each site rates each time control separately, so the chart names both.
  const title = source && speed ? `Rating, ${SOURCE_LABELS[source]} ${SPEED_LABELS[speed].toLowerCase()}` : 'Rating'
  if (points.length < 2) {
    return (
      <Card title={title} eyebrow="Progression">
        <NotEnough>Imported games from Lichess or Chess.com carry your rating. Two or more in one time control draw this line.</NotEnough>
      </Card>
    )
  }
  const first = points[0]!.rating
  const last = points[points.length - 1]!.rating
  const peak = Math.max(...points.map((p) => p.rating))
  const chart: TrendPoint[] = points.map((p, i) => ({
    title: formatDate(p.at),
    sub: `Game ${i + 1} of ${points.length}`,
    tick: shortDate(p.at),
    value: p.rating,
  }))
  return (
    <Card title={title} eyebrow="Progression">
      <Headline value={String(last)} caption="Latest imported rating, as written by the site">
        <span>
          <Delta value={last - first} /> <span className="ml-1">over {points.length} games</span>
        </span>
        <span>
          Peak <b className="font-semibold text-text tabular-nums">{peak}</b>
        </span>
      </Headline>
      <TrendChart
        points={chart}
        label="Line chart of your rating after each game"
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
    </Card>
  )
}

export function AccuracyCard({ data, onOpen }: { data: Data; onOpen: (id: string) => void }) {
  const { trend } = data
  if (trend.length < 2) {
    return (
      <Card title="Accuracy by game" eyebrow="Review quality">
        <div className="flex flex-col items-center gap-3 py-8 text-center">
          <EmptyArt kind="analysis" />
          <NotEnough>Review at least two of your games to see a trend.</NotEnough>
        </div>
      </Card>
    )
  }
  const last = trend[trend.length - 1]!
  const best = trend.reduce((a, b) => (b.accuracy > a.accuracy ? b : a))
  const chart: TrendPoint[] = trend.map((p) => ({ title: formatDate(p.at), sub: `vs ${p.opponent}`, tick: shortDate(p.at), value: p.accuracy, average: p.average }))
  return (
    <Card title="Accuracy by game" eyebrow="Review quality">
      <Headline value={last.average.toFixed(1)} caption="5-game average">
        <span>
          Best <b className="font-semibold text-text tabular-nums">{best.accuracy.toFixed(1)}</b> vs {best.opponent}
        </span>
      </Headline>
      <TrendChart
        points={chart}
        dots
        domain={[Math.max(0, Math.floor((Math.min(...trend.map((p) => p.accuracy)) - 4) / 10) * 10), 100]}
        format={(n) => n.toFixed(n % 1 ? 1 : 0)}
        label="Chart of your accuracy in each reviewed game, with the five-game average"
        valueName="accuracy"
        onSelect={(index) => trend[index] && onOpen(trend[index]!.gameId)}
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
      <p className="mt-1 text-[0.8125rem] text-faint">Click a dot to open that game.</p>
    </Card>
  )
}

export function PuzzleLevelCard({ data }: { data: Data }) {
  const { puzzles } = data
  if (puzzles.length < 2) {
    return (
      <Card title="Puzzle level" eyebrow="Tactics">
        <NotEnough>Solve a few puzzles to see how your level moves.</NotEnough>
      </Card>
    )
  }
  const first = puzzles[0]!.level
  const last = puzzles[puzzles.length - 1]!.level
  const chart: TrendPoint[] = puzzles.map((p) => ({ title: formatDate(p.at), sub: `Puzzle ${p.index}, rated ${p.rating}`, tick: shortDate(p.at), value: p.level }))
  return (
    <Card title="Puzzle level" eyebrow="Tactics">
      <Headline value={String(last)} caption="Level after the last first try">
        <span>
          <Delta value={last - first} /> <span className="ml-1">over {puzzles.length} puzzles</span>
        </span>
        <span>
          <b className="font-semibold text-text tabular-nums">{data.solved}</b> of {puzzles.length} solved first try
        </span>
      </Headline>
      <TrendChart
        points={chart}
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
      <p className="mt-1 text-[0.8125rem] text-faint">The level is a FoundyChess practice number, not an official rating.</p>
    </Card>
  )
}
