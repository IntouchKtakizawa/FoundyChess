import { ArrowRight, CalendarDays, Check, Import, ScanSearch, Unplug } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router'
import { BoardControls } from '@/components/board/BoardControls'
import { ChessBoard } from '@/components/board/ChessBoard'
import { GameCard } from '@/components/games/GameCard'
import { Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { OpeningCards } from '@/components/reports/OpeningCards'
import { buttonClass, Card, Loading, OutcomeBar, ResultStrip, Stat } from '@/components/ui'
import { Avatar, PlatformBadge } from '@/components/ui/Avatar'
import { BoardStrip, PieceDuo } from '@/components/ui/ChessArt'
import { useAccount, useCollection } from '@/contexts/AccountContext'
import { SOURCE_LABELS, SPEED_LABELS } from '@/features/chess/library'
import { parsePgn } from '@/features/chess/pgn'
import { START_FEN } from '@/features/chess/position'
import { createTree, lineEnd, ROOT } from '@/features/chess/tree'
import { recentResults, summarisePlayer } from '@/features/games/view'
import { savedAccounts } from '@/features/imports/accounts'
import { isDue } from '@/features/openings/repertoire'
import { puzzleProgress } from '@/features/puzzles/level'
import { accuracyTrend, classCounts, ownGames, results, reviewByGame } from '@/features/stats/aggregate'
import { weaknesses } from '@/features/stats/insights'
import { ratingSeries } from '@/features/stats/reports'
import { ENDGAMES } from '@/features/training/endgames'
import { mistakeExercises } from '@/features/training/mistakes'
import { useBook } from '@/hooks/useBook'
import { useGameTree } from '@/hooks/useGameTree'
import type { Side, StoredGame, StoredReview } from '@/types'
import { cx, dayKey, plural } from '@/utils'

const DAY = 86_400_000
const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

export default function OverviewPage() {
  const { user } = useAccount()
  const games = useCollection('games')
  const reviews = useCollection('reviews')
  const attempts = useCollection('attempts')
  const lines = useCollection('repertoire')
  const sessions = useCollection('sessions')
  const data = useMemo(() => {
    if (!games || !reviews || !attempts || !lines || !sessions) return null
    const recent = [...games].sort((a, b) => b.playedAt - a.playedAt)
    const map = reviewByGame(reviews)
    const own = ownGames(games)
    const trend = accuracyTrend(own, map)
    const solvedMistakes = new Set(sessions.filter((item) => item.kind === 'mistake' && item.success).map((item) => item.refId))
    const doneEndgames = new Set(sessions.filter((item) => item.kind === 'endgame' && item.success).map((item) => item.refId))
    const mistakes = mistakeExercises(games, reviews, sessions).filter((item) => !solvedMistakes.has(item.id)).length
    // Days with any practice, from puzzle attempts and training sessions.
    const practice = new Map<string, number>()
    for (const time of [...attempts.map((item) => item.attemptedAt), ...sessions.map((item) => item.at)]) practice.set(dayKey(time), (practice.get(dayKey(time)) ?? 0) + 1)
    return {
      recent,
      map,
      analysed: recent.filter((game) => map.has(game.id)),
      overall: results(own),
      accuracy: trend.at(-1)?.average ?? null,
      puzzles: puzzleProgress(attempts),
      attempts: attempts.length,
      dailyDone: attempts.some((item) => item.mode === 'daily' && dayKey(item.attemptedAt) === dayKey()),
      due: lines.filter((line) => isDue(line)).length,
      mistakes,
      solvedMistakes: solvedMistakes.size,
      endgamesDone: doneEndgames.size,
      nextEndgame: ENDGAMES.find((item) => !doneEndgames.has(item.id)),
      sessionsThisWeek: sessions.filter((item) => item.at > Date.now() - 7 * DAY).length,
      practice,
      player: summarisePlayer(games),
      own,
      series: ratingSeries(own, 'all'),
      brilliants: classCounts(own, map).brilliant ?? 0,
      insights: weaknesses(games, reviews, attempts).slice(0, 3),
      strip: recentResults(own, 12),
      started: games.length + attempts.length + lines.length + sessions.length > 0,
    }
  }, [attempts, games, lines, reviews, sessions])
  const { book } = useBook()
  if (!data) return <Loading />

  // Estimates are rough and say so. They come from how many items are waiting, not from a model.
  const next = [
    { show: !data.dailyDone, to: '/puzzles?mode=daily', title: 'Solve the daily puzzle', note: data.puzzles.dailyStreak ? `${plural(data.puzzles.dailyStreak, 'day')} in a row so far` : 'A new one every day', minutes: 3 },
    { show: data.due > 0, to: '/training?section=openings', title: 'Drill your openings', note: `${plural(data.due, 'line')} due`, minutes: Math.min(15, Math.max(2, data.due * 2)) },
    { show: data.mistakes > 0, to: '/training?section=mistakes', title: 'Fix your own mistakes', note: `${plural(data.mistakes, 'position')} from reviewed games`, minutes: Math.min(15, Math.max(3, data.mistakes)) },
    { show: Boolean(data.nextEndgame), to: `/training?section=endgames&id=${data.nextEndgame?.id}`, title: `Endgame: ${data.nextEndgame?.name}`, note: data.nextEndgame?.goal === 'win' ? 'Win it against Stockfish' : 'Hold the draw against Stockfish', minutes: 8 },
    { show: true, to: '/training?section=calculation', title: 'Calculate a line', note: 'In your head, then compare', minutes: 6 },
  ]
    .filter((item) => item.show)
    .slice(0, 4)
  const firstName = user?.name?.split(' ')[0]
  const accounts = savedAccounts()
  const unreviewed = data.recent.filter((game) => game.userSide && !data.map.has(game.id)).length

  return (
    <>
      <header className="panel relative mb-4 overflow-hidden p-5 sm:p-6">
        <BoardStrip className="pointer-events-none absolute inset-y-0 right-0 hidden h-full w-1/2 opacity-25 [mask-image:linear-gradient(90deg,transparent,black_70%)] md:block" cols={14} rows={5} />
        <PieceDuo className="pointer-events-none absolute right-6 bottom-0 hidden h-28 w-36 opacity-90 lg:block" />
        <div className="relative flex flex-wrap items-center gap-x-5 gap-y-4">
          {data.started && data.player.name ? <Avatar name={data.player.name} size={64} /> : null}
          <div className="min-w-0 flex-1">
            <h1 className="display text-2xl sm:text-3xl">{data.started ? `Welcome back${firstName ? `, ${firstName}` : ''}` : 'Find out where your games are decided'}</h1>
            <p className="mt-1.5 flex flex-wrap items-center gap-2 text-muted">
              {data.started && data.player.name && (
                <>
                  <span className="font-semibold text-text">{data.player.name}</span>
                  {data.player.source && <PlatformBadge source={data.player.source} />}
                  <span aria-hidden>·</span>
                </>
              )}
              {data.started
                ? unreviewed
                  ? `${plural(unreviewed, 'game')} of yours ${unreviewed === 1 ? 'is' : 'are'} waiting for a review.`
                  : 'Your reviews are up to date.'
                : 'Import a game and Stockfish reviews every move on your device. You see what each one cost, what was better, and what to practice next.'}
            </p>
            <div className="mt-4 flex flex-wrap gap-2.5">
              <Link to="/import" className={buttonClass('primary')}>
                <Import size={16} aria-hidden />
                Import games
              </Link>
              <Link to="/analysis" className={buttonClass('secondary')}>
                <ScanSearch size={16} aria-hidden />
                Quick analysis
              </Link>
            </div>
          </div>
        </div>
      </header>

      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <div className="min-w-0 space-y-4">
          {data.started && (
            <Card>
              <section aria-label="Performance" data-testid="performance">
                <dl className="grid grid-cols-2 gap-x-6 gap-y-5 sm:grid-cols-5">
                  <Stat label={data.overall.games ? `points, ${plural(data.overall.games, 'game')}` : 'no finished games'} value={data.overall.score === null ? '–' : `${Math.round(data.overall.score * 100)}%`} />
                  <Stat label="recent accuracy" value={data.accuracy === null ? '–' : data.accuracy.toFixed(1)} />
                  <Stat label="puzzle level" value={data.attempts ? String(data.puzzles.level) : '–'} />
                  <Stat label="sessions this week" value={String(data.sessionsThisWeek)} />
                  <Stat label="brilliant moves" value={data.map.size ? String(data.brilliants) : '–'} note={data.map.size ? undefined : 'Review a game'} />
                </dl>
                {data.strip.length > 0 && (
                  <div className="mt-4">
                    <ResultStrip results={data.strip} />
                    <OutcomeBar win={data.overall.win} draw={data.overall.draw} loss={data.overall.loss} className="mt-2" />
                  </div>
                )}
                <Link to="/statistics" className="mt-3 inline-block py-1 text-sm font-medium text-accent-text underline underline-offset-4">
                  All reports
                </Link>
              </section>
            </Card>
          )}

          {data.series.points.length >= 2 && (
            <Card title={`Rating, ${data.series.speed ? SPEED_LABELS[data.series.speed].toLowerCase() : ''}`} action={<Link to="/statistics" className="text-sm font-medium text-accent-text underline underline-offset-4">Reports</Link>}>
              <div role="img" aria-label="Line chart of your rating over your imported games" className="h-40">
                <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 480, height: 160 }}>
                  <LineChart data={data.series.points.map((point, index) => ({ ...point, index: index + 1 }))} margin={{ top: 6, right: 8, left: -22, bottom: 0 }}>
                    <XAxis dataKey="index" hide />
                    <YAxis stroke="var(--line-strong)" tick={{ fill: 'var(--muted)', fontSize: 11 }} tickLine={false} axisLine={false} domain={['dataMin - 20', 'dataMax + 20']} />
                    <Tooltip contentStyle={{ background: 'var(--raised)', border: '1px solid var(--line-strong)', borderRadius: 8, fontSize: 13, color: 'var(--text)' }} labelFormatter={() => ''} isAnimationActive={false} />
                    <Line type="monotone" dataKey="rating" name="Rating" stroke="var(--accent)" strokeWidth={3} dot={false} activeDot={{ r: 5 }} animationDuration={250} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </Card>
          )}
          {data.insights.length > 0 && (
            <Card title="Insights from your games">
              <ul className="grid gap-2" data-testid="insights">
                {data.insights.map((item) => (
                  <li key={item.id} className="rounded-xl border bg-bg p-3">
                    <p className="text-sm font-semibold">{item.title}</p>
                    <p className="mt-0.5 text-[0.8125rem] text-muted">{item.detail}</p>
                    <Link to={item.action.to} className={buttonClass('primary', 'sm', 'mt-2.5')}>
                      {item.action.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </Card>
          )}
          {data.own.some((game) => game.opening) && (
          <Card title="Opening performance" action={<Link to="/statistics?tab=openings" className="text-sm font-medium text-accent-text underline underline-offset-4">All openings</Link>}>
            <OpeningCards games={data.own} book={book} limit={2} dense />
          </Card>
          )}

          <Card title="Accounts and ratings" action={<Link to="/library" className="text-sm font-medium text-accent-text underline underline-offset-4">Games</Link>}>
            {data.player.ratings.length ? (
              <ul className="grid grid-cols-2 gap-2.5 sm:grid-cols-4" data-testid="ratings">
                {data.player.ratings.slice(0, 4).map((item) => (
                  <li key={item.speed} className="rounded-lg border bg-bg px-3 py-2">
                    <span className="block text-[0.6875rem] tracking-wide text-muted uppercase">{SPEED_LABELS[item.speed]}</span>
                    <span className="font-mono text-lg font-semibold">{item.rating}</span>
                    {item.change !== 0 && <span className={cx('ml-1.5 font-mono text-[0.75rem]', item.change > 0 ? 'text-pos' : 'text-neg')}>{item.change > 0 ? '+' : ''}{item.change}</span>}
                    <span className="block text-[0.75rem] text-faint">{plural(item.games, 'game')}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted">Ratings come from the games you import from Lichess or Chess.com.</p>
            )}
            <p className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[0.8125rem] text-muted">
              {accounts.lichess || accounts.chesscom ? (
                <>
                  {accounts.lichess && <span>Lichess: <span className="font-medium text-text">{accounts.lichess}</span></span>}
                  {accounts.chesscom && <span>Chess.com: <span className="font-medium text-text">{accounts.chesscom}</span></span>}
                  <span className="text-faint">remembered on this device</span>
                </>
              ) : (
                <span className="inline-flex items-center gap-1.5"><Unplug size={14} aria-hidden />No account used yet. {data.player.name && `Your games are under ${data.player.name}${data.player.source ? ` (${SOURCE_LABELS[data.player.source]})` : ''}.`}</span>
              )}
            </p>
            <p className="sr-only">Ratings as written by the sites in imported games.</p>
          </Card>

          {data.recent.length > 0 && (
            <Card title="Recent games" action={<Link to="/library" className="text-sm font-medium text-accent-text underline underline-offset-4">Game library</Link>}>
              <ul className="grid gap-2" data-testid="recent-games">
                {data.recent.slice(0, 5).map((game) => (
                  <GameCard key={game.id} game={game} review={data.map.get(game.id)} detailed={false} />
                ))}
              </ul>
            </Card>
          )}
          <Card title="Saved analyses">
            {data.analysed.length ? (
              <ul className="grid gap-2" data-testid="saved-analyses">
                {data.analysed.slice(0, 4).map((game) => (
                  <GameCard key={game.id} game={game} review={data.map.get(game.id)} detailed={false} />
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted">Open a game and start a review. Its results are saved here.</p>
            )}
          </Card>
        </div>

        <div className="min-w-0 space-y-4">
          <WeekCard practice={data.practice} />
          <Card title={data.started ? 'Daily training' : 'Start practicing'}>
            <ul className="grid gap-2">
              {next.map((item) => (
                <li key={item.to}>
                  <Link to={item.to} className="group flex min-h-14 items-center gap-3 rounded-lg border bg-bg px-3 py-2 transition-[border-color,transform] duration-150 hover:-translate-y-px hover:border-line-strong">
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-medium">{item.title}</span>
                      <span className="block text-[0.8125rem] text-muted">{item.note}</span>
                    </span>
                    <span className="rounded-md bg-raised px-1.5 py-0.5 font-mono text-[0.6875rem] text-muted" title="A rough estimate">about {item.minutes} min</span>
                    <ArrowRight size={16} aria-hidden className="text-faint group-hover:text-accent-text" />
                  </Link>
                </li>
              ))}
            </ul>
          </Card>
          {data.started && (
            <Card title="Training progress">
              <dl className="grid grid-cols-2 gap-x-4 gap-y-3">
                <Stat label="Puzzle level" value={data.attempts ? String(data.puzzles.level) : '–'} />
                <Stat label="Endgames done" value={`${data.endgamesDone}/${ENDGAMES.length}`} />
                <Stat label="Mistakes fixed" value={String(data.solvedMistakes)} note={data.mistakes ? `${data.mistakes} still open` : undefined} />
                <Stat label="Openings due" value={String(data.due)} />
              </dl>
            </Card>
          )}
          <Card title="Latest game">
            <HeroBoard key={data.recent[0]?.id ?? 'empty'} game={data.recent[0]} review={data.recent[0] && data.map.get(data.recent[0].id)} />
          </Card>
        </div>
      </div>
    </>
  )
}

/** Monday to Sunday of this week. A day is filled when something was practised that day. */
function WeekCard({ practice }: { practice: Map<string, number> }) {
  const today = new Date()
  today.setHours(12, 0, 0, 0)
  const monday = today.getTime() - ((today.getDay() + 6) % 7) * DAY
  const days = WEEKDAYS.map((label, index) => {
    const time = monday + index * DAY
    return { label, key: dayKey(time), done: practice.get(dayKey(time)) ?? 0, today: dayKey(time) === dayKey(), future: time > today.getTime() && dayKey(time) !== dayKey() }
  })
  const active = days.filter((day) => day.done).length
  return (
    <Card title="This week" action={<span className="flex items-center gap-1.5 text-[0.8125rem] text-muted"><CalendarDays size={14} aria-hidden />{active} of 7 days</span>}>
      <ol className="grid grid-cols-7 gap-1.5" aria-label="Practice days this week">
        {days.map((day) => (
          <li
            key={day.key}
            aria-current={day.today ? 'date' : undefined}
            className={cx('flex flex-col items-center gap-1 rounded-lg border py-2 text-[0.6875rem]', day.today ? 'border-accent bg-raised' : 'border-line', day.future && 'border-dashed')}
          >
            <span className="text-muted">{day.label}</span>
            <span className={cx('flex size-6 items-center justify-center rounded-full', day.done ? 'bg-pos text-black' : 'bg-bg text-faint')}>
              {day.done ? <Check size={14} aria-label={`${plural(day.done, 'session')}`} /> : <span aria-hidden>·</span>}
            </span>
          </li>
        ))}
      </ol>
    </Card>
  )
}

/** The latest game, or an open board that names the opening as moves are made. */
function HeroBoard({ game, review }: { game?: StoredGame; review?: StoredReview }) {
  const [initial] = useState(() => {
    if (!game) return createTree(START_FEN)
    try {
      return parsePgn(game.pgn)
    } catch {
      return createTree(START_FEN)
    }
  })
  const state = useGameTree(initial)
  const { go } = state
  const { book } = useBook()
  const [orientation, setOrientation] = useState<Side>(game?.userSide ?? 'w')
  useEffect(() => {
    if (game) go(lineEnd(initial, ROOT))
  }, [game, go, initial])
  const name = useMemo(() => book?.classify(state.fens) ?? null, [book, state.fens])
  const { node } = state
  return (
    <div data-testid="hero-board">
      <ChessBoard
        fen={node.fen}
        orientation={orientation}
        movable="both"
        onMove={state.play}
        lastMove={node.uci ? { from: node.uci.slice(0, 2), to: node.uci.slice(2, 4) } : null}
        label="Board preview"
      />
      <BoardControls game={state} onFlip={() => setOrientation((side) => (side === 'w' ? 'b' : 'w'))} />
      <div className="mt-2 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 text-sm">
        <p className="min-w-0 text-muted" aria-live="polite">
          {game ? (
            <>
              <span className="font-medium text-text">
                {game.white} vs {game.black}
              </span>
              {name && `, ${name.name}`}
            </>
          ) : (
            (name?.name ?? 'Make a move to see the opening name')
          )}
        </p>
        <Link to={game ? `/analysis?game=${encodeURIComponent(game.id)}` : `/analysis?fen=${encodeURIComponent(node.fen)}`} className="py-1 font-medium text-accent-text underline underline-offset-4">
          {game ? (review ? 'Open the review' : 'Review this game') : 'Analyze this position'}
        </Link>
      </div>
    </div>
  )
}
