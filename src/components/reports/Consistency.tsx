import { Fragment, useMemo } from 'react'
import { Link } from 'react-router'
import { Card } from '@/components/ui'
import {
  accuracyBins,
  accuracySpread,
  bestAndWorst,
  blunderFree,
  CONSISTENCY_MINIMUM,
  ERROR_KINDS,
  errorCount,
  errorsOverTime,
  gameAccuracies,
  type BucketUnit,
  type ErrorBucket,
  type ErrorKind,
  type GameAccuracy,
} from '@/features/stats/consistency'
import { opponentOf } from '@/features/games/view'
import { formatDate, plural } from '@/utils'
import { BarChart } from './BarChart'
import { DataTable, ERROR_FILL, Facts, gameLink, Method, NotEnough, textLink } from './common'
import { percent, type Data } from './model'

const KIND_LABELS: Record<ErrorKind, string> = { blunder: 'Blunders', missed: 'Missed', mistake: 'Mistakes', inaccuracy: 'Inaccuracies' }

const bucketName = (start: number, unit: BucketUnit) => {
  const date = new Date(start)
  if (unit === 'week') return `Week of ${formatDate(start)}`
  if (unit === 'month') return date.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })
  return `Quarter ${Math.floor(date.getMonth() / 3) + 1}, ${date.getFullYear()}`
}

const bucketTick = (start: number, unit: BucketUnit, index: number) => {
  const date = new Date(start)
  if (unit === 'week') return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
  if (unit === 'month') return date.toLocaleDateString('en-GB', index === 0 || date.getMonth() === 0 ? { month: 'short', year: '2-digit' } : { month: 'short' })
  return `Q${Math.floor(date.getMonth() / 3) + 1} ${String(date.getFullYear()).slice(2)}`
}

export function ErrorTrend({ data }: { data: Data }) {
  const { unit, buckets, undated } = useMemo(() => errorsOverTime(data.own, data.map), [data])
  const per100 = (bucket: ErrorBucket, kind: ErrorKind) => (bucket[kind] / bucket.moves) * 100
  const enough = (bucket: ErrorBucket) => bucket.moves >= CONSISTENCY_MINIMUM.bucketMoves
  const sample = (bucket: ErrorBucket) => (bucket.moves ? `${plural(bucket.moves, 'move')}, ${plural(bucket.games, 'game')}` : 'No reviewed games')
  const drawn = buckets.filter(enough)
  return (
    <Card title="Errors per 100 moves">
      {!drawn.length ? (
        <NotEnough>
          A bar needs at least {CONSISTENCY_MINIMUM.bucketMoves} of your reviewed moves within one week or month.{' '}
          <Link to="/library" className={textLink}>
            Review more games
          </Link>
        </NotEnough>
      ) : (
        <>
          <BarChart
            label={`Your errors per 100 moves in each ${unit}, by kind`}
            valueName="per 100 moves"
            format={(value) => value.toFixed(1)}
            parts={ERROR_KINDS.map((kind) => ({ key: kind, label: KIND_LABELS[kind], color: ERROR_FILL[kind] }))}
            bars={buckets.map((bucket, index) => ({
              key: String(bucket.start),
              title: bucketName(bucket.start, unit),
              tick: bucketTick(bucket.start, unit, index),
              values: enough(bucket) ? ERROR_KINDS.map((kind) => per100(bucket, kind)) : null,
              note: enough(bucket) || !bucket.moves ? sample(bucket) : `Too few moves: ${bucket.moves}`,
            }))}
            table={
              <DataTable head={[unit === 'week' ? 'Week' : unit === 'month' ? 'Month' : 'Quarter', 'Games', 'Your moves', ...ERROR_KINDS.map((kind) => KIND_LABELS[kind]), 'All']}>
                {buckets.map((bucket) => (
                  <tr key={bucket.start}>
                    <td>{bucketName(bucket.start, unit)}</td>
                    <td>{bucket.games}</td>
                    <td>{bucket.moves}</td>
                    {ERROR_KINDS.map((kind) => (
                      <td key={kind}>{enough(bucket) ? per100(bucket, kind).toFixed(1) : '–'}</td>
                    ))}
                    <td>{enough(bucket) ? ((errorCount(bucket) / bucket.moves) * 100).toFixed(1) : '–'}</td>
                  </tr>
                ))}
              </DataTable>
            }
          />
          <p className="mt-1 text-[0.8125rem] text-muted">
            All your errors of a {unit} over all your reviewed moves of that {unit}. A dash marks a {unit} with fewer than {CONSISTENCY_MINIMUM.bucketMoves} moves.
            {undated > 0 && ` ${plural(undated, 'reviewed game')} without a date ${undated === 1 ? 'is' : 'are'} left out.`}
          </p>
        </>
      )}
    </Card>
  )
}

function GameList({ title, mean, rows }: { title: string; mean: number; rows: GameAccuracy[] }) {
  return (
    <div className="min-w-0">
      <h3 className="flex items-baseline justify-between gap-3 border-b border-line-strong pb-1.5 text-sm font-semibold">
        {title}
        <span className="text-[0.8125rem] font-normal text-muted tabular-nums">mean {mean.toFixed(1)}</span>
      </h3>
      <ul>
        {rows.slice(0, 5).map(({ game, accuracy }) => (
          <li key={game.id} className="border-b border-line last:border-0">
            <Link to={gameLink(game.id)} className="flex items-center gap-3 py-1.5 text-sm hover:text-accent-text pointer-coarse:min-h-11">
              <span className="w-10 shrink-0 font-semibold tabular-nums">{accuracy.toFixed(1)}</span>
              <span className="min-w-0 flex-1 truncate">vs {opponentOf(game)?.name}</span>
              <span className="shrink-0 text-[0.8125rem] text-muted">{formatDate(game.playedAt)}</span>
            </Link>
          </li>
        ))}
      </ul>
      {rows.length > 5 && <p className="mt-1 text-[0.8125rem] text-muted">and {rows.length - 5} more</p>}
    </div>
  )
}

/** Not the "consistency" of a single game in its review: this one looks at how much whole games differ. */
export function SpreadCard({ data }: { data: Data }) {
  const rows = useMemo(() => gameAccuracies(data.own, data.map), [data])
  const spread = accuracySpread(rows)
  const tenths = bestAndWorst(rows)
  if (!spread) {
    return (
      <Card title="Spread of game accuracy">
        <NotEnough>
          Needs {CONSISTENCY_MINIMUM.games} reviewed games; this selection has {rows.length}.{' '}
          <Link to="/library" className={textLink}>
            Choose a game to review
          </Link>
        </NotEnough>
      </Card>
    )
  }
  const values = rows.map((row) => row.accuracy)
  // Narrow bins show the shape when results are close together.
  const bins = accuracyBins(rows, Math.max(...values) - Math.min(...values) <= 30 ? 2 : 5)
  const name = (bin: (typeof bins)[number]) => `${bin.from} to ${bin.to}`
  return (
    <Card title="Spread of game accuracy">
      <div className="grid grid-cols-1 gap-x-8 gap-y-5 xl:grid-cols-2">
        <div className="min-w-0">
          <Facts
            className="mb-3"
            items={[
              { label: 'Median', value: spread.median.toFixed(1) },
              { label: 'Middle half', value: `${spread.lowerQuartile.toFixed(1)} to ${spread.upperQuartile.toFixed(1)}` },
              { label: 'Standard deviation', value: spread.deviation.toFixed(1) },
              { label: 'Games', value: spread.games },
            ]}
          />
          <BarChart
            whole
            tickAt="start"
            endTick={String(bins.at(-1)!.to)}
            height={180}
            label="Number of your games by accuracy"
            valueName="games"
            parts={[{ key: 'games', label: 'Games', color: 'var(--accent)' }]}
            bars={bins.map((bin) => ({ key: String(bin.from), title: `Accuracy ${name(bin)}`, tick: String(bin.from), values: [bin.games], note: `${percent(bin.games / rows.length)} of ${rows.length} games` }))}
            table={
              <DataTable head={['Accuracy', 'Games', 'Share']}>
                {bins.map((bin) => (
                  <tr key={bin.from}>
                    <td>{name(bin)}</td>
                    <td>{bin.games}</td>
                    <td>{percent(bin.games / rows.length)}</td>
                  </tr>
                ))}
              </DataTable>
            }
          />
        </div>
        {tenths ? (
          <div className="grid min-w-0 content-start gap-x-6 gap-y-5 sm:grid-cols-2">
            <GameList title="Best tenth" mean={tenths.best.mean} rows={tenths.best.games} />
            <GameList title="Worst tenth" mean={tenths.worst.mean} rows={tenths.worst.games} />
          </div>
        ) : (
          <NotEnough>Your best and worst tenth appear from {CONSISTENCY_MINIMUM.tenth} reviewed games.</NotEnough>
        )}
      </div>
      <Method>
        <p>The standard deviation (sample form) says how far a typical game lies from your mean. Half of your games fall within the middle half, between the two quartiles. A small spread means even results, not good ones.</p>
        <p>A tenth is the number of reviewed games divided by ten, rounded up. Short games often score very high or very low.</p>
      </Method>
    </Card>
  )
}

export function BlunderRuns({ data }: { data: Data }) {
  const clean = useMemo(() => blunderFree(data.own, data.map), [data])
  if (clean.reviewed < CONSISTENCY_MINIMUM.games) {
    return (
      <Card title="Games without a blunder">
        <NotEnough>
          Needs {CONSISTENCY_MINIMUM.games} reviewed games; this selection has {clean.reviewed}.
        </NotEnough>
      </Card>
    )
  }
  const runs = clean.runs.filter((run) => run.games > 1).slice(0, 4)
  const longest = runs[0]?.games ?? 1
  return (
    <Card title="Games without a blunder">
      <Facts
        className="mb-4"
        items={[
          { label: 'Share of games', value: percent(clean.clean / clean.reviewed), note: `${clean.clean} of ${clean.reviewed} reviewed` },
          { label: 'Current run', value: clean.current },
          { label: 'Longest run', value: clean.runs[0]?.games ?? 0 },
        ]}
      />
      {runs.length > 0 && (
        <dl className="grid grid-cols-[1.5rem_minmax(3rem,1fr)_auto] items-center gap-x-3 gap-y-2 text-sm" aria-label="Longest runs of games without a blunder">
          {runs.map((run) => (
            <Fragment key={run.from}>
              <dt className="text-right font-semibold tabular-nums">{run.games}</dt>
              <dd aria-hidden className="h-2 rounded bg-well">
                <span className="block h-full rounded bg-accent" style={{ width: `${(run.games / longest) * 100}%` }} />
              </dd>
              <dd className="text-[0.8125rem] text-muted">{formatDate(run.from) === formatDate(run.to) ? formatDate(run.from) : `${formatDate(run.from)} to ${formatDate(run.to)}`}</dd>
            </Fragment>
          ))}
        </dl>
      )}
      <p className="mt-3 text-[0.8125rem] text-muted">A run counts reviewed games in order of play. Games that were not reviewed are skipped, so a blunder in one of them goes unseen.{clean.undated > 0 && ` ${plural(clean.undated, 'reviewed game')} without a date ${clean.undated === 1 ? 'counts' : 'count'} in the share only.`}</p>
    </Card>
  )
}
