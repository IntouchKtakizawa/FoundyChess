import { ChartNoAxesCombined } from 'lucide-react'
import { useMemo, useState, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router'
import { Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { buttonClass, EmptyState, Loading, PageHeader, Section, Segmented, Select } from '@/components/ui'
import { useCollection } from '@/contexts/AccountContext'
import { SOURCE_LABELS, SPEED_LABELS } from '@/features/chess/library'
import { puzzleProgress } from '@/features/puzzles/level'
import {
  accuracyTrend,
  byOpening,
  bySpeed,
  byTheme,
  importedRatings,
  mistakesByPhase,
  ownGames,
  PHASE_LABELS,
  results,
  reviewByGame,
  type GroupRow,
  type Results,
  type StatsFilter,
} from '@/features/stats/aggregate'
import type { GameSource, Speed } from '@/types'
import { formatDate, plural } from '@/utils'

const RANGES = [
  { value: 30, label: '30 days' },
  { value: 90, label: '90 days' },
  { value: 365, label: '1 year' },
  { value: 0, label: 'All time' },
]
const percent = (value: number | null) => (value === null ? '–' : `${Math.round(value * 100)}%`)
const AXIS = { stroke: 'var(--line-strong)', tick: { fill: 'var(--muted)', fontSize: 12 }, tickLine: false } as const
const TOOLTIP = {
  contentStyle: { background: 'var(--raised)', border: '1px solid var(--line-strong)', borderRadius: 6, fontSize: 13, color: 'var(--text)' },
  itemStyle: { color: 'var(--text)' },
  labelStyle: { color: 'var(--muted)' },
  isAnimationActive: false,
} as const

export default function StatisticsPage() {
  const games = useCollection('games')
  const reviews = useCollection('reviews')
  const attempts = useCollection('attempts')
  const navigate = useNavigate()
  const [days, setDays] = useState(0)
  const [speed, setSpeed] = useState<StatsFilter['speed']>('all')
  const [source, setSource] = useState<StatsFilter['source']>('all')
  const data = useMemo(() => {
    if (!games || !reviews || !attempts) return null
    const from = days ? Date.now() - days * 86_400_000 : null
    const own = ownGames(games, { from, speed, source })
    const map = reviewByGame(reviews)
    const tries = attempts.filter((attempt) => from === null || attempt.attemptedAt >= from).sort((a, b) => a.attemptedAt - b.attemptedAt)
    const rated = tries.filter((attempt) => attempt.rated)
    const trend = accuracyTrend(own, map)
    return {
      own,
      unassigned: games.filter((game) => game.userSide === null).length,
      overall: results(own),
      reviewed: own.filter((game) => map.has(game.id)).length,
      trend,
      accuracy: trend.length ? trend.reduce((sum, point) => sum + point.accuracy, 0) / trend.length : null,
      openings: byOpening(own, map),
      speeds: bySpeed(own, map, SPEED_LABELS),
      phases: mistakesByPhase(own, map).filter((row) => row.moves > 0),
      themes: byTheme(tries),
      puzzles: rated.map((attempt, index) => ({ index: index + 1, level: attempt.levelAfter, at: attempt.attemptedAt, rating: attempt.puzzleRating })),
      solved: rated.filter((attempt) => attempt.solved).length,
      level: puzzleProgress(attempts).level,
      ratings: importedRatings(own),
    }
  }, [attempts, days, games, reviews, source, speed])
  if (!data || !games || !attempts) return <Loading />

  if (!games.length && !attempts.length) {
    return (
      <>
        <PageHeader title="Statistics" />
        <EmptyState
          icon={ChartNoAxesCombined}
          title="No statistics yet"
          action={
            <Link to="/import" className={buttonClass('primary')}>
              Import games
            </Link>
          }
        >
          Every number on this page comes from your own games and puzzles. Import some games or solve a few puzzles to start.
        </EmptyState>
      </>
    )
  }

  return (
    <>
      <PageHeader title="Statistics" />
      <div className="mb-6 flex flex-wrap items-center gap-2">
        <Segmented label="Date range" value={days} onChange={setDays} options={RANGES} />
        <Select label="Time control" hideLabel value={speed} onChange={(event) => setSpeed(event.target.value as Speed | 'all')}>
          <option value="all">All time controls</option>
          {Object.entries(SPEED_LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </Select>
        <Select label="Source" hideLabel value={source} onChange={(event) => setSource(event.target.value as GameSource | 'all')}>
          <option value="all">All sources</option>
          {Object.entries(SOURCE_LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </Select>
      </div>

      <div className="space-y-9">
        <section aria-label="Summary" className="grid gap-x-10 gap-y-6 lg:grid-cols-[minmax(0,1fr)_auto]">
          <div>
            <p className="mb-2 text-sm text-muted" data-testid="result-summary">
              {data.overall.games ? `${plural(data.overall.games, 'finished game')}, ${percent(data.overall.score)} of the points` : 'No finished games in this selection'}
            </p>
            <ResultBar row={data.overall} large />
          </div>
          <dl className="grid grid-cols-3 gap-x-8 lg:min-w-96">
            <Figure label="Games reviewed" value={String(data.reviewed)} />
            <Figure label="Average accuracy" value={data.accuracy === null ? '–' : data.accuracy.toFixed(1)} />
            <Figure label="Puzzle level" value={data.puzzles.length ? String(data.level) : '–'} />
          </dl>
        </section>
        {data.unassigned > 0 && (
          <p className="text-sm text-muted">
            {plural(data.unassigned, 'saved game is', 'saved games are')} left out because your side is not known. Open such a game in Analysis and choose the side you played to include it.
          </p>
        )}

        <div className="grid gap-x-10 gap-y-9 xl:grid-cols-2">
          <Section title="Accuracy by game">
            {data.trend.length < 2 ? (
              <NotEnough>Review at least two of your games to see a trend.</NotEnough>
            ) : (
              <ChartFrame
                label="Line chart of your accuracy in each reviewed game"
                table={
                  <DataTable head={['Date', 'Opponent', 'Accuracy', '5-game average']}>
                    {data.trend.map((point) => (
                      <tr key={point.gameId}>
                        <td>{formatDate(point.at)}</td>
                        <td>{point.opponent}</td>
                        <td>{point.accuracy.toFixed(1)}</td>
                        <td>{point.average.toFixed(1)}</td>
                      </tr>
                    ))}
                  </DataTable>
                }
              >
                <LineChart data={data.trend} margin={{ top: 8, right: 12, left: -18, bottom: 0 }} onClick={(event) => {
                  const point = data.trend[Number(event?.activeTooltipIndex)]
                  if (point) void navigate(`/analysis?game=${encodeURIComponent(point.gameId)}`)
                }}>
                  <CartesianGrid stroke="var(--line)" vertical={false} />
                  <XAxis dataKey="index" {...AXIS} minTickGap={24} />
                  <YAxis {...AXIS} axisLine={false} domain={[(min: number) => Math.max(0, Math.floor((min - 4) / 10) * 10), 100]} />
                  <Tooltip
                    {...TOOLTIP}
                    cursor={{ stroke: 'var(--line-strong)' }}
                    labelFormatter={(_, payload) => {
                      const point = payload?.[0]?.payload as (typeof data.trend)[number] | undefined
                      return point ? `${point.opponent}, ${formatDate(point.at)}` : ''
                    }}
                    formatter={(value) => Number(value).toFixed(1)}
                  />
                  <Legend wrapperStyle={{ fontSize: 13 }} formatter={(value) => <span className="text-muted">{value}</span>} />
                  <Line type="linear" dataKey="accuracy" name="Game" stroke="var(--faint)" strokeWidth={0} dot={{ r: 4, fill: 'var(--faint)', strokeWidth: 0 }} activeDot={{ r: 6 }} legendType="circle" isAnimationActive={false} />
                  <Line type="linear" dataKey="average" name="5-game average" stroke="var(--accent)" strokeWidth={2} dot={false} activeDot={false} isAnimationActive={false} />
                </LineChart>
              </ChartFrame>
            )}
          </Section>

          <Section title="Mistakes per 100 moves">
            {!data.phases.length ? (
              <NotEnough>Review your own games to see in which phase you go wrong.</NotEnough>
            ) : (
              <ChartFrame
                label="Bar chart of inaccuracies, mistakes, missed opportunities and blunders per 100 moves in each phase"
                table={
                  <DataTable head={['Phase', 'Your moves', 'Inaccuracies', 'Mistakes', 'Missed', 'Blunders']}>
                    {data.phases.map((row) => (
                      <tr key={row.phase}>
                        <td>{PHASE_LABELS[row.phase]}</td>
                        <td>{row.moves}</td>
                        <td>{row.inaccuracy}</td>
                        <td>{row.mistake}</td>
                        <td>{row.missed}</td>
                        <td>{row.blunder}</td>
                      </tr>
                    ))}
                  </DataTable>
                }
              >
                <BarChart
                  layout="vertical"
                  margin={{ top: 4, right: 16, left: 10, bottom: 0 }}
                  barSize={22}
                  data={data.phases.map((row) => ({
                    name: PHASE_LABELS[row.phase],
                    Blunders: (row.blunder / row.moves) * 100,
                    Missed: (row.missed / row.moves) * 100,
                    Mistakes: (row.mistake / row.moves) * 100,
                    Inaccuracies: (row.inaccuracy / row.moves) * 100,
                  }))}
                >
                  <CartesianGrid stroke="var(--line)" horizontal={false} />
                  <XAxis type="number" {...AXIS} allowDecimals={false} />
                  <YAxis type="category" dataKey="name" {...AXIS} axisLine={false} width={88} />
                  <Tooltip {...TOOLTIP} cursor={{ fill: 'var(--raised)' }} formatter={(value) => Number(value).toFixed(1)} />
                  <Legend wrapperStyle={{ fontSize: 13 }} itemSorter={null} formatter={(value) => <span className="text-muted">{value}</span>} />
                  {/* Severity is ordered, so it is one hue from strong to weak. */}
                  <Bar dataKey="Blunders" stackId="a" fill="var(--accent)" stroke="var(--bg)" strokeWidth={2} isAnimationActive={false} />
                  <Bar dataKey="Missed" stackId="a" fill="color-mix(in oklab, var(--accent) 78%, var(--surface))" stroke="var(--bg)" strokeWidth={2} isAnimationActive={false} />
                  <Bar dataKey="Mistakes" stackId="a" fill="color-mix(in oklab, var(--accent) 58%, var(--surface))" stroke="var(--bg)" strokeWidth={2} isAnimationActive={false} />
                  <Bar dataKey="Inaccuracies" stackId="a" fill="color-mix(in oklab, var(--accent) 28%, var(--surface))" stroke="var(--bg)" strokeWidth={2} isAnimationActive={false} />
                </BarChart>
              </ChartFrame>
            )}
          </Section>
        </div>

        <div className="grid gap-x-10 gap-y-9 xl:grid-cols-2">
          <Section title="Openings">
            {data.openings.length ? <GroupTable rows={data.openings} first="Opening" limit={10} /> : <NotEnough>No games with a recognized opening in this selection.</NotEnough>}
          </Section>
          <div className="space-y-9">
            <Section title="Time controls">{data.speeds.length ? <GroupTable rows={data.speeds} first="Time control" /> : <NotEnough>No games in this selection.</NotEnough>}</Section>
            <Section title="Imported ratings">
              {data.ratings.length ? (
                <>
                  <DataTable head={['Site', 'Time control', 'First', 'Latest', 'Games']} visible>
                    {data.ratings.map((row) => (
                      <tr key={row.source + row.speed}>
                        <td>{SOURCE_LABELS[row.source]}</td>
                        <td>{SPEED_LABELS[row.speed]}</td>
                        <td>{row.first}</td>
                        <td>{row.latest}</td>
                        <td>{row.games}</td>
                      </tr>
                    ))}
                  </DataTable>
                  <p className="mt-2 text-[0.8125rem] text-faint">As written by each site in your imported games. Ratings from different sites cannot be compared.</p>
                </>
              ) : (
                <NotEnough>Games imported from Lichess or Chess.com bring their ratings here.</NotEnough>
              )}
            </Section>
          </div>
        </div>

        <div className="grid gap-x-10 gap-y-9 xl:grid-cols-2">
          <Section title="Puzzle level">
            {data.puzzles.length < 2 ? (
              <NotEnough>Solve a few puzzles to see how your level moves.</NotEnough>
            ) : (
              <>
                <ChartFrame
                  label="Line chart of your puzzle level after each first try"
                  table={
                    <DataTable head={['Date', 'Puzzle rating', 'Level after']}>
                      {data.puzzles.map((point) => (
                        <tr key={point.index}>
                          <td>{formatDate(point.at)}</td>
                          <td>{point.rating}</td>
                          <td>{point.level}</td>
                        </tr>
                      ))}
                    </DataTable>
                  }
                >
                  <LineChart data={data.puzzles} margin={{ top: 8, right: 12, left: -8, bottom: 0 }}>
                    <CartesianGrid stroke="var(--line)" vertical={false} />
                    <XAxis dataKey="index" {...AXIS} minTickGap={24} />
                    <YAxis {...AXIS} axisLine={false} domain={['dataMin - 30', 'dataMax + 30']} tickFormatter={(value: number) => String(Math.round(value))} />
                    <Tooltip {...TOOLTIP} cursor={{ stroke: 'var(--line-strong)' }} labelFormatter={(value) => `Puzzle ${value}`} />
                    <Line type="linear" dataKey="level" name="Level" stroke="var(--accent)" strokeWidth={2} dot={false} activeDot={{ r: 5 }} isAnimationActive={false} />
                  </LineChart>
                </ChartFrame>
                <p className="mt-2 text-[0.8125rem] text-faint">
                  {data.solved} of {data.puzzles.length} solved on the first try. The level is a FoundyChess practice number, not an official rating.
                </p>
              </>
            )}
          </Section>
          <Section title="Tactics, weakest first">
            {data.themes.length ? (
              <ul className="space-y-2.5" data-testid="theme-rates">
                {data.themes.map((row) => (
                  <li key={row.id} className="grid grid-cols-[9rem_minmax(0,1fr)_6.5rem] items-center gap-3 text-sm">
                    <span className="truncate">{row.label}</span>
                    <span className="h-2 overflow-hidden rounded-sm bg-raised" aria-hidden>
                      <span className="block h-full rounded-sm bg-accent" style={{ width: `${row.rate * 100}%` }} />
                    </span>
                    <span className="text-right whitespace-nowrap text-muted">
                      {percent(row.rate)} of {row.attempts}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <NotEnough>Puzzles you solve are counted here by theme.</NotEnough>
            )}
          </Section>
        </div>
      </div>
    </>
  )
}

const NotEnough = ({ children }: { children: ReactNode }) => <p className="text-sm text-muted">{children}</p>

function Figure({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col-reverse justify-end">
      <dt className="text-[0.8125rem] text-muted">{label}</dt>
      <dd className="display text-3xl">{value}</dd>
    </div>
  )
}

const PARTS = [
  { key: 'win', label: 'won', color: 'var(--c-best)' },
  { key: 'draw', label: 'drawn', color: 'var(--faint)' },
  { key: 'loss', label: 'lost', color: 'var(--c-blunder)' },
] as const

function ResultBar({ row, large }: { row: Results; large?: boolean }) {
  const bar = (
    <span aria-hidden className={`flex gap-0.5 overflow-hidden rounded-sm bg-raised ${large ? 'h-5' : 'h-2'}`}>
      {PARTS.map((part) => row[part.key] > 0 && <span key={part.key} style={{ flexGrow: row[part.key], background: part.color }} />)}
    </span>
  )
  if (!large) return bar
  return (
    <>
      {bar}
      <p className="mt-2 flex gap-5 text-sm">
        {PARTS.map((part) => (
          <span key={part.key} className="flex items-center gap-1.5">
            <span aria-hidden className="size-2.5 rounded-sm" style={{ background: part.color }} />
            <span className="font-semibold">{row[part.key]}</span>
            <span className="text-muted">{part.label}</span>
          </span>
        ))}
      </p>
    </>
  )
}

function GroupTable({ rows, first, limit = Infinity }: { rows: GroupRow[]; first: string; limit?: number }) {
  const [all, setAll] = useState(false)
  const shown = all ? rows : rows.slice(0, limit)
  return (
    <>
      <div className="scroll-thin overflow-x-auto">
        <table className="stats-table">
          <thead>
            <tr>
              <th>{first}</th>
              <th>Games</th>
              <th className="w-28">Won, drawn, lost</th>
              <th>Score</th>
              <th>Accuracy</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((row) => (
              <tr key={row.key}>
                <td>{row.label}</td>
                <td>{row.games}</td>
                <td>
                  <ResultBar row={row} />
                  <span className="sr-only">{`${row.win} won, ${row.draw} drawn, ${row.loss} lost`}</span>
                </td>
                <td>{percent(row.score)}</td>
                <td>{row.accuracy === null ? '–' : row.accuracy.toFixed(1)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {rows.length > limit && (
        <button type="button" className={buttonClass('ghost', 'sm', 'mt-1')} onClick={() => setAll((value) => !value)}>
          {all ? 'Show fewer' : `Show all ${rows.length}`}
        </button>
      )}
    </>
  )
}

function DataTable({ head, children, visible }: { head: string[]; children: ReactNode; visible?: boolean }) {
  const table = (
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
  )
  return <div className={`scroll-thin overflow-auto ${visible ? '' : 'max-h-64'}`}>{table}</div>
}

/** A chart with the same numbers available as a table. */
function ChartFrame({ label, table, children }: { label: string; table: ReactNode; children: React.ReactElement }) {
  const [asTable, setAsTable] = useState(false)
  return (
    <div>
      {asTable ? (
        table
      ) : (
        <div role="img" aria-label={label} className="h-64">
          <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 480, height: 256 }}>
            {children}
          </ResponsiveContainer>
        </div>
      )}
      <button type="button" className={buttonClass('ghost', 'sm', 'mt-1')} onClick={() => setAsTable((value) => !value)}>
        {asTable ? 'Show chart' : 'Show as table'}
      </button>
    </div>
  )
}
