import { ChartNoAxesCombined, Clock, Crown, Flame, Puzzle, BookOpen } from 'lucide-react'
import { useMemo, useState, type ReactNode } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { OpeningCards } from '@/components/reports/OpeningCards'
import { buttonClass, Card, EmptyState, Loading, OutcomeBar, PageHeader, ResultStrip, Segmented, Select, Stat, Tabs } from '@/components/ui'
import { useCollection } from '@/contexts/AccountContext'
import { SOURCE_LABELS, SPEED_LABELS } from '@/features/chess/library'
import { recentResults } from '@/features/games/view'
import { puzzleProgress } from '@/features/puzzles/level'
import {
  accuracyTrend,
  byOpening,
  bySpeed,
  byTheme,
  classCounts,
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
import { activity, bySide, conversion, ratingSeries, timeUse } from '@/features/stats/reports'
import { useBook } from '@/hooks/useBook'
import type { GameSource, MoveClass, PuzzleAttempt, Speed, StoredGame, StoredReview } from '@/types'
import { formatDate, plural } from '@/utils'

const RANGES = [
  { value: 30, label: '30 days' },
  { value: 90, label: '90 days' },
  { value: 365, label: '1 year' },
  { value: 0, label: 'All time' },
]
const TABS = [
  { value: 'overview', label: 'Overview', icon: ChartNoAxesCombined },
  { value: 'blunders', label: 'Blunders', icon: Flame },
  { value: 'tactics', label: 'Tactics', icon: Puzzle },
  { value: 'conversion', label: 'Conversion', icon: Crown },
  { value: 'time', label: 'Time management', icon: Clock },
  { value: 'openings', label: 'Openings', icon: BookOpen },
] as const
type TabId = (typeof TABS)[number]['value']
const CLASS_ORDER: MoveClass[] = ['brilliant', 'great', 'best', 'excellent', 'good', 'inaccuracy', 'mistake', 'blunder']
const percent = (value: number | null) => (value === null ? '–' : `${Math.round(value * 100)}%`)
const AXIS = { stroke: 'var(--line-strong)', tick: { fill: 'var(--muted)', fontSize: 12 }, tickLine: false } as const
const TOOLTIP = {
  contentStyle: { background: 'var(--raised)', border: '1px solid var(--line-strong)', borderRadius: 8, fontSize: 13, color: 'var(--text)' },
  itemStyle: { color: 'var(--text)' },
  labelStyle: { color: 'var(--muted)' },
  isAnimationActive: false,
} as const

function buildReport(games: readonly StoredGame[], reviews: readonly StoredReview[], attempts: readonly PuzzleAttempt[], days: number, speed: StatsFilter['speed'], source: StatsFilter['source']) {
  const from = days ? Date.now() - days * 86_400_000 : null
  const own = ownGames(games, { from, speed, source })
  const map = reviewByGame(reviews)
  const tries = attempts.filter((attempt) => from === null || attempt.attemptedAt >= from).sort((a, b) => a.attemptedAt - b.attemptedAt)
  const rated = tries.filter((attempt) => attempt.rated)
  const trend = accuracyTrend(own, map)
  return {
    own,
    map,
    unassigned: games.filter((game) => game.userSide === null).length,
    overall: results(own),
    reviewed: own.filter((game) => map.has(game.id)).length,
    trend,
    accuracy: trend.length ? trend.reduce((sum, point) => sum + point.accuracy, 0) / trend.length : null,
    openings: byOpening(own, map),
    speeds: bySpeed(own, map, SPEED_LABELS),
    phases: mistakesByPhase(own, map).filter((row) => row.moves > 0),
    classes: classCounts(own, map),
    themes: byTheme(tries),
    puzzles: rated.map((attempt, index) => ({ index: index + 1, level: attempt.levelAfter, at: attempt.attemptedAt, rating: attempt.puzzleRating })),
    solved: rated.filter((attempt) => attempt.solved).length,
    level: puzzleProgress(attempts).level,
    ratings: importedRatings(own),
    series: ratingSeries(own, speed),
    sides: bySide(own, map),
    weeks: activity(own),
    strip: recentResults(own),
    conversion: conversion(own, map),
  }
}

export default function StatisticsPage() {
  const games = useCollection('games')
  const reviews = useCollection('reviews')
  const attempts = useCollection('attempts')
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const tab: TabId = TABS.some((item) => item.value === params.get('tab')) ? (params.get('tab') as TabId) : 'overview'
  const [days, setDays] = useState(0)
  const [speed, setSpeed] = useState<StatsFilter['speed']>('all')
  const [source, setSource] = useState<StatsFilter['source']>('all')
  const { book } = useBook(tab === 'openings' || tab === 'overview')
  const data = useMemo(() => (games && reviews && attempts ? buildReport(games, reviews, attempts, days, speed, source) : null), [attempts, days, games, reviews, source, speed])
  // Parsing every PGN for clock times is the slowest report, so it waits until its tab is open.
  const clocks = useMemo(() => (tab === 'time' && data ? timeUse(data.own) : null), [data, tab])
  if (!data || !games || !attempts) return <Loading />

  if (!games.length && !attempts.length) {
    return (
      <>
        <PageHeader title="Reports" />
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
      <PageHeader title="Reports" intro="Every figure is counted from your own imported and reviewed games, and your puzzle attempts." />
      <Tabs<TabId> label="Report" value={tab} options={TABS} onChange={(value) => setParams(value === 'overview' ? {} : { tab: value }, { replace: true })} className="mb-3" />
      <div className="mb-5 flex flex-wrap items-center gap-2">
        <Segmented label="Date range" value={days} onChange={setDays} options={RANGES} />
        <Select label="Time control" hideLabel value={speed} onChange={(event) => setSpeed(event.target.value as Speed | 'all')}>
          <option value="all">All time controls</option>
          {Object.entries(SPEED_LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </Select>
        <Select label="Platform" hideLabel value={source} onChange={(event) => setSource(event.target.value as GameSource | 'all')}>
          <option value="all">All platforms</option>
          {Object.entries(SOURCE_LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </Select>
      </div>
      {data.unassigned > 0 && (
        <p className="mb-4 text-sm text-muted">
          {plural(data.unassigned, 'saved game is', 'saved games are')} left out because your side is not known. Open such a game in Analysis and choose the side you played to include it.
        </p>
      )}

      <div key={tab} className="page-in space-y-4">
        {tab === 'overview' && <Overview data={data} onOpen={(id) => void navigate(`/analysis?game=${encodeURIComponent(id)}`)} book={book} games={data.own} />}
        {tab === 'blunders' && <Blunders data={data} />}
        {tab === 'tactics' && <Tactics data={data} />}
        {tab === 'conversion' && <Conversion data={data} />}
        {tab === 'time' && clocks && <TimeUse use={clocks} />}
        {tab === 'openings' && (
          <>
            <Card title="Openings you play most">
              <OpeningCards games={data.own} book={book} limit={12} />
            </Card>
            <Card title="All openings">
              {data.openings.length ? <GroupTable rows={data.openings} first="Opening" limit={10} /> : <NotEnough>No games with a recognized opening in this selection.</NotEnough>}
            </Card>
          </>
        )}
      </div>
    </>
  )
}

type Data = ReturnType<typeof buildReport>

function Overview({ data, onOpen, book, games }: { data: Data; onOpen: (id: string) => void; book: ReturnType<typeof useBook>['book']; games: Data['own'] }) {
  const sideName = { w: 'White', b: 'Black' } as const
  return (
    <>
      <Card>
        <section aria-label="Summary" className="grid gap-x-10 gap-y-5 lg:grid-cols-[minmax(0,1fr)_auto]">
          <div>
            <p className="mb-2 text-sm text-muted" data-testid="result-summary">
              {data.overall.games ? `${plural(data.overall.games, 'finished game')}, ${percent(data.overall.score)} of the points` : 'No finished games in this selection'}
            </p>
            <ResultBar row={data.overall} large />
            {data.strip.length > 0 && <ResultStrip results={data.strip} className="mt-3" />}
          </div>
          <dl className="grid grid-cols-3 gap-x-8 lg:min-w-96">
            <Stat label="Games reviewed" value={String(data.reviewed)} />
            <Stat label="Average accuracy" value={data.accuracy === null ? '–' : data.accuracy.toFixed(1)} note={data.accuracy === null ? 'No reviewed games yet' : undefined} />
            <Stat label="Puzzle level" value={data.puzzles.length ? String(data.level) : '–'} />
          </dl>
        </section>
      </Card>

      <div className="grid gap-4 xl:grid-cols-2">
        <Card title={data.series.speed ? `Rating, ${SPEED_LABELS[data.series.speed].toLowerCase()}` : 'Rating'}>
          {data.series.points.length < 2 ? (
            <NotEnough>Imported games from Lichess or Chess.com carry your rating. Two or more in one time control draw this line.</NotEnough>
          ) : (
            <>
              <ChartFrame
                label="Line chart of your rating after each game"
                table={
                  <DataTable head={['Date', 'Rating']}>
                    {data.series.points.map((point) => (
                      <tr key={point.gameId}>
                        <td>{formatDate(point.at)}</td>
                        <td>{point.rating}</td>
                      </tr>
                    ))}
                  </DataTable>
                }
              >
                <LineChart data={data.series.points.map((point, index) => ({ ...point, index: index + 1 }))} margin={{ top: 8, right: 12, left: -8, bottom: 0 }}>
                  <CartesianGrid stroke="var(--line)" vertical={false} />
                  <XAxis dataKey="index" {...AXIS} minTickGap={24} />
                  <YAxis {...AXIS} axisLine={false} domain={['dataMin - 20', 'dataMax + 20']} tickFormatter={(value: number) => String(Math.round(value))} />
                  <Tooltip {...TOOLTIP} cursor={{ stroke: 'var(--line-strong)' }} labelFormatter={(_, payload) => formatDate((payload?.[0]?.payload as { at: number } | undefined)?.at ?? 0)} />
                  <Line type="monotone" dataKey="rating" name="Rating" stroke="var(--accent)" strokeWidth={2} dot={false} activeDot={{ r: 5 }} animationDuration={250} />
                </LineChart>
              </ChartFrame>
              <p className="mt-2 text-[0.8125rem] text-faint">As written by the site in your imported games.</p>
            </>
          )}
        </Card>
        <AccuracyCard data={data} onOpen={onOpen} />
      </div>

      <div className="grid gap-4 lg:grid-cols-2 xl:grid-cols-3">
        <Card title="White and Black">
          <ul className="space-y-4">
            {data.sides.map((row) => (
              <li key={row.side}>
                <div className="mb-1.5 flex items-baseline justify-between text-sm">
                  <span className="font-semibold">{sideName[row.side]}</span>
                  <span className="text-muted">{row.games ? `${plural(row.games, 'game')}, ${percent(row.score)} of the points` : 'No finished games'}</span>
                </div>
                <OutcomeBar win={row.win} draw={row.draw} loss={row.loss} />
                <p className="mt-1.5 text-[0.8125rem] text-muted">
                  {row.win}W {row.draw}D {row.loss}L · accuracy {row.accuracy === null ? 'unavailable' : row.accuracy.toFixed(1)}
                </p>
              </li>
            ))}
          </ul>
        </Card>
        <Card title="By time control">{data.speeds.length ? <GroupTable rows={data.speeds} first="Time control" /> : <NotEnough>No games in this selection.</NotEnough>}</Card>
        <Card title="Activity" className="lg:col-span-2 xl:col-span-1">
          <Heatmap weeks={data.weeks} />
        </Card>
      </div>

      <Card title="Opening performance" action={<Link to="/statistics?tab=openings" className="text-sm font-medium text-accent-text underline underline-offset-4">All openings</Link>}>
        <OpeningCards games={games} book={book} limit={3} />
      </Card>

      <Card title="Imported ratings">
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
      </Card>
    </>
  )
}

function AccuracyCard({ data, onOpen }: { data: Data; onOpen: (id: string) => void }) {
  return (
    <Card title="Accuracy by game">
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
          <LineChart
            data={data.trend}
            margin={{ top: 8, right: 12, left: -18, bottom: 0 }}
            onClick={(event) => {
              const point = data.trend[Number(event?.activeTooltipIndex)]
              if (point) onOpen(point.gameId)
            }}
          >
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
            <Line type="linear" dataKey="accuracy" name="Game" stroke="var(--faint)" strokeWidth={0} dot={{ r: 4, fill: 'var(--faint)', strokeWidth: 0 }} activeDot={{ r: 6 }} legendType="circle" animationDuration={250} />
            <Line type="linear" dataKey="average" name="5-game average" stroke="var(--accent)" strokeWidth={2} dot={false} activeDot={false} animationDuration={250} />
          </LineChart>
        </ChartFrame>
      )}
    </Card>
  )
}

/** Games per day. Shade is a count, so it is also in each cell's label. */
function Heatmap({ weeks }: { weeks: Data['weeks'] }) {
  const max = Math.max(1, ...weeks.flat().map((day) => day.games))
  const total = weeks.flat().reduce((sum, day) => sum + day.games, 0)
  return (
    <div>
      <div role="img" aria-label={`${plural(total, 'game')} in the last ${weeks.length} weeks`} className="scroll-thin flex gap-1 overflow-x-auto pb-1">
        {weeks.map((week) => (
          <div key={week[0]!.key} className="flex flex-col gap-1">
            {week.map((day) => (
              <span
                key={day.key}
                title={`${formatDate(day.date)}: ${plural(day.games, 'game')}`}
                className="size-3.5 rounded-[3px] bg-raised"
                style={day.games ? { background: `color-mix(in oklab, var(--accent) ${30 + Math.round((day.games / max) * 70)}%, var(--raised))` } : undefined}
              />
            ))}
          </div>
        ))}
      </div>
      <p className="mt-1.5 text-[0.8125rem] text-faint">{total ? `${plural(total, 'game')} in ${weeks.length} weeks, by the day they were played` : 'No games in the last 18 weeks'}</p>
    </div>
  )
}

function Blunders({ data }: { data: Data }) {
  const total = Object.values(data.classes).reduce((sum, value) => sum + (value ?? 0), 0)
  return (
    <div className="grid gap-4 xl:grid-cols-2">
      <Card title="Mistakes per 100 moves">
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
              <Bar dataKey="Blunders" stackId="a" fill="var(--accent)" stroke="var(--surface)" strokeWidth={2} animationDuration={250} />
              <Bar dataKey="Missed" stackId="a" fill="color-mix(in oklab, var(--accent) 78%, var(--surface))" stroke="var(--surface)" strokeWidth={2} animationDuration={250} />
              <Bar dataKey="Mistakes" stackId="a" fill="color-mix(in oklab, var(--accent) 58%, var(--surface))" stroke="var(--surface)" strokeWidth={2} animationDuration={250} />
              <Bar dataKey="Inaccuracies" stackId="a" fill="color-mix(in oklab, var(--accent) 28%, var(--surface))" stroke="var(--surface)" strokeWidth={2} animationDuration={250} />
            </BarChart>
          </ChartFrame>
        )}
      </Card>
      <Card title="Your moves by quality">
        {total ? (
          <ul className="space-y-2" data-testid="move-classes">
            {CLASS_ORDER.filter((name) => data.classes[name]).map((name) => (
              <li key={name} className="grid grid-cols-[6.5rem_minmax(0,1fr)_4.5rem] items-center gap-3 text-sm">
                <span className="capitalize">{name}</span>
                <span aria-hidden className="h-2 overflow-hidden rounded-full bg-raised">
                  <span className="block h-full rounded-full" style={{ width: `${((data.classes[name] ?? 0) / total) * 100}%`, background: `var(--c-${name})` }} />
                </span>
                <span className="text-right text-muted">{data.classes[name]}</span>
              </li>
            ))}
          </ul>
        ) : (
          <NotEnough>Review your own games to see how your moves were rated.</NotEnough>
        )}
      </Card>
    </div>
  )
}

function Tactics({ data }: { data: Data }) {
  return (
    <div className="grid gap-4 xl:grid-cols-2">
      <Card title="Puzzle level">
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
                <Line type="linear" dataKey="level" name="Level" stroke="var(--accent)" strokeWidth={2} dot={false} activeDot={{ r: 5 }} animationDuration={250} />
              </LineChart>
            </ChartFrame>
            <p className="mt-2 text-[0.8125rem] text-faint">
              {data.solved} of {data.puzzles.length} solved on the first try. The level is a FoundyChess practice number, not an official rating.
            </p>
          </>
        )}
      </Card>
      <Card title="Tactics, weakest first">
        {data.themes.length ? (
          <ul className="space-y-2.5" data-testid="theme-rates">
            {data.themes.map((row) => (
              <li key={row.id} className="grid grid-cols-[9rem_minmax(0,1fr)_6.5rem] items-center gap-3 text-sm">
                <span className="truncate">{row.label}</span>
                <span className="h-2 overflow-hidden rounded-full bg-raised" aria-hidden>
                  <span className="block h-full rounded-full bg-accent" style={{ width: `${row.rate * 100}%` }} />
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
      </Card>
    </div>
  )
}

function Conversion({ data }: { data: Data }) {
  const { winning, losing, reviewed } = data.conversion
  if (!reviewed) return <Card><NotEnough>Review some of your finished games. Conversion compares the engine's view of your position with how the game ended.</NotEnough></Card>
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card title="Winning positions">
        <dl className="grid grid-cols-3 gap-4">
          <Stat label="Reached" value={String(winning.games)} />
          <Stat label="Converted" value={percent(winning.games ? winning.won / winning.games : null)} tone="pos" note={`${winning.won} won`} />
          <Stat label="Thrown away" value={String(winning.lost)} tone={winning.lost ? 'neg' : undefined} note={`${winning.drawn} drawn`} />
        </dl>
        <OutcomeBar win={winning.won} draw={winning.drawn} loss={winning.lost} className="mt-4" />
      </Card>
      <Card title="Losing positions">
        <dl className="grid grid-cols-2 gap-4">
          <Stat label="Reached" value={String(losing.games)} />
          <Stat label="Saved" value={percent(losing.games ? losing.saved / losing.games : null)} tone="pos" note={`${losing.saved} drawn or won`} />
        </dl>
      </Card>
      <p className="text-[0.8125rem] text-faint lg:col-span-2">
        Counted over {plural(reviewed, 'reviewed game')}. A position is winning or losing when Stockfish gave you at least an 80% expected score after move 10 (a 20% score for losing).
      </p>
    </div>
  )
}

function TimeUse({ use }: { use: ReturnType<typeof timeUse> }) {
  if (!use.withClocks) {
    return (
      <Card>
        <NotEnough>
          None of the {plural(use.total, 'game')} in this selection carries clock times. Lichess and Chess.com imports do; PGN files only when they contain clock comments. This report is unavailable, not zero.
        </NotEnough>
      </Card>
    )
  }
  const slowest = Math.max(1, ...use.perMove.map((row) => row.seconds))
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card title="Average time per move">
        <ul className="space-y-3" data-testid="time-per-move">
          {use.perMove.map((row) => (
            <li key={row.label} className="grid grid-cols-[8.5rem_minmax(0,1fr)_4rem] items-center gap-3 text-sm">
              <span>{row.label}</span>
              <span aria-hidden className="h-2 overflow-hidden rounded-full bg-raised">
                <span className="block h-full rounded-full bg-accent" style={{ width: `${(row.seconds / slowest) * 100}%` }} />
              </span>
              <span className="text-right text-muted">{row.moves ? `${row.seconds.toFixed(1)} s` : '–'}</span>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-[0.8125rem] text-faint">{use.withClocks} of {plural(use.total, 'game')} carry clock times.</p>
      </Card>
      <Card title="Short on time">
        <dl className="grid grid-cols-3 gap-4">
          <Stat label="Games" value={String(use.lowTime.games)} note="clock under 10% of start" />
          <Stat label="Score then" value={percent(use.lowTime.scoreLow)} />
          <Stat label="Score otherwise" value={percent(use.lowTime.scoreOther)} />
        </dl>
      </Card>
    </div>
  )
}

const NotEnough = ({ children }: { children: ReactNode }) => <p className="text-sm text-muted">{children}</p>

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
