import { lazy, Suspense, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { GameRow } from '@/components/GameRow'
import { ratingPools, recentForm, type Period } from '@/components/home/form'
import { GuestSteps } from '@/components/home/GuestSteps'
import { NextUp } from '@/components/home/NextUp'
import { practiceDays, practiceStreak } from '@/components/home/practice'
import { QuickAnalysis } from '@/components/home/QuickAnalysis'
import { RecentGames } from '@/components/home/RecentGames'
import { HomeSkeleton } from '@/components/home/Skeleton'
import { Summary } from '@/components/home/Summary'
import { AccuracyCard, more, PerformanceCard, RatingHistoryCard } from '@/components/home/Trends'
import { Week } from '@/components/home/Week'
import { NotEnough } from '@/components/reports/common'
import { MissingList, PlanItem } from '@/components/training/Plan'
import { buttonClass, Card, Skeleton } from '@/components/ui'
import { useAccount, useCollection } from '@/contexts/AccountContext'
import { SPEED_LABELS } from '@/features/chess/library'
import { opponentOf } from '@/features/games/view'
import { puzzleProgress } from '@/features/puzzles/level'
import { accuracyTrend, byOpening, bySpeed, ownGames, reviewByGame } from '@/features/stats/aggregate'
import { describeSources, ratingHistories, recentAnalyses } from '@/features/stats/reports'
import { trainingPlan } from '@/features/training/recommend'
import type { StoredGame } from '@/types'
import { formatDate, plural } from '@/utils'

// Returning players never see this board, so they do not download it.
const HeroBoard = lazy(() => import('@/components/home/HeroBoard').then((module) => ({ default: module.HeroBoard })))

const PRACTICE = [
  { to: '/puzzles?mode=daily', title: 'Daily puzzle', note: 'The same one for everybody today' },
  { to: '/puzzles', title: 'Puzzles', note: 'Tactics near your level' },
  { to: '/training?section=endgames', title: 'Endgame lessons', note: 'Theory positions against Stockfish' },
  { to: '/training?section=calculation', title: 'Calculate a line', note: 'In your head, then compare' },
]

export default function OverviewPage() {
  const { user } = useAccount()
  const navigate = useNavigate()
  const games = useCollection('games')
  const reviews = useCollection('reviews')
  const attempts = useCollection('attempts')
  const lines = useCollection('repertoire')
  const sessions = useCollection('sessions')
  const [period, setPeriod] = useState<Period>(30)
  const data = useMemo(() => {
    if (!games || !reviews || !attempts || !lines || !sessions) return null
    // Undated games come last, whatever sign the other dates have.
    const recent = [...games].sort((a, b) => Number(b.playedAt !== 0) - Number(a.playedAt !== 0) || b.playedAt - a.playedAt)
    const map = reviewByGame(reviews)
    const own = ownGames(games)
    return {
      recent,
      map,
      own,
      analysed: recentAnalyses(games, reviews),
      // Undated games have no place in the order, so they must not enter the average either.
      trend: accuracyTrend(own.filter((game) => game.playedAt !== 0), map),
      level: attempts.length ? puzzleProgress(attempts).level : null,
      // A puzzle solved again is still one puzzle.
      solved: new Set(attempts.filter((item) => item.solved).map((item) => item.puzzleId)).size,
      unassigned: recent.filter((game) => !game.userSide),
      waiting: recent.filter((game) => game.userSide && !map.has(game.id)),
      practice: practiceDays(attempts, sessions),
      histories: ratingHistories(own),
      speeds: bySpeed(own, map, SPEED_LABELS),
      openings: byOpening(own, map),
      plan: trainingPlan({ games, reviews, attempts, lines, sessions }),
      started: games.length + attempts.length + lines.length + sessions.length > 0,
    }
  }, [attempts, games, lines, reviews, sessions])
  const form = useMemo(() => data && { form: recentForm(data.own, data.map, period), pools: ratingPools(data.histories, period) }, [data, period])
  if (!data || !form) return <HomeSkeleton />
  if (!data.started) return <GuestHome signedIn={Boolean(user)} />

  const firstName = user?.name?.split(' ')[0]
  const openGame = (id: string) => void navigate(`/analysis?game=${encodeURIComponent(id)}`)
  const streak = practiceStreak(data.practice)
  const [first, ...others] = data.plan.items

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-center gap-x-6 gap-y-2">
        <div>
          <h1 className="display text-2xl">{firstName ? `Welcome back, ${firstName}` : 'Overview'}</h1>
          <p className="text-[0.8125rem] text-muted">
            {plural(data.recent.length, 'game')} saved, {plural(data.analysed.length, 'game')} analysed
          </p>
        </div>
        <div className="min-w-0 flex-1 basis-72 lg:ml-auto lg:max-w-[46rem]">
          <QuickAnalysis compact />
        </div>
      </header>

      <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-[minmax(0,1.9fr)_minmax(0,1fr)]">
        <div className="contents min-w-0 xl:block xl:space-y-4">
          <Summary
            form={form.form}
            pools={form.pools}
            period={period}
            onPeriod={setPeriod}
            sources={describeSources(data.own)}
            unassigned={data.unassigned.length}
            unassignedId={data.unassigned[0]?.id}
            level={data.level}
            solved={data.solved}
          />
          <section aria-labelledby="recent-title" className="panel overflow-hidden max-xl:order-3">
            <div className="flex items-center justify-between gap-3 px-4 py-2">
              <h2 id="recent-title" className="text-base font-semibold">
                Recent games
              </h2>
              {data.recent.length > 0 && (
                <Link to="/library" className={more}>
                  All games
                </Link>
              )}
            </div>
            {data.recent.length > 0 ? (
              <RecentGames games={data.recent.slice(0, 8)} reviews={data.map} />
            ) : (
              <div className="border-t border-line px-4 py-3">
                <NotEnough>
                  No games yet.{' '}
                  <Link to="/import" className={more}>
                    Import some
                  </Link>{' '}
                  or{' '}
                  <Link to="/play" className={more}>
                    play one here
                  </Link>
                  .
                </NotEnough>
              </div>
            )}
          </section>
        </div>

        <div className="contents min-w-0 xl:block xl:space-y-4">
          <section aria-labelledby="next-title" className="panel overflow-hidden max-xl:order-2" data-testid="next-step">
            <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-2">
              <h2 id="next-title" className="text-base font-semibold">
                Do this next
              </h2>
              <Link to="/training" className={more}>
                Full plan
              </Link>
            </div>
            {first ? <PlanItem item={first} lead narrow /> : <MissingList missing={data.plan.missing} />}
            {others.length > 0 && (
              <ol start={2} className="divide-y divide-line border-t border-line">
                {others.slice(0, 2).map((item) => (
                  <li key={item.id}>
                    <Link to={item.task.to} className="flex items-baseline justify-between gap-4 px-4 py-2 text-[0.8125rem] hover:bg-raised pointer-coarse:min-h-[44px] pointer-coarse:items-center">
                      <span className="min-w-0 truncate font-medium">{item.finding}</span>
                      <span className="shrink-0 text-muted tabular-nums">{item.pointsPerGame === null ? 'no estimate' : `${item.pointsPerGame.toFixed(2)} a game`}</span>
                    </Link>
                  </li>
                ))}
              </ol>
            )}
          </section>
          {data.waiting.length > 0 && <Waiting games={data.waiting} />}
          <div className="max-xl:order-4">
            <Week practice={data.practice} title="Practice" note={streak ? `${plural(streak, 'day')} in a row` : undefined} />
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
        <RatingHistoryCard histories={data.histories} />
        <AccuracyCard trend={data.trend} onOpen={openGame} />
        <PerformanceCard title="By time control" first="Time control" rows={data.speeds} to="/statistics" empty="Unavailable until a game with your side known is saved." />
        <PerformanceCard title="Most played openings" first="Opening" rows={data.openings} to="/statistics?tab=openings" empty="Unavailable until a game with a recognised opening and your side is saved." />
      </div>
      <Card title="Recent analyses">
        {data.analysed.length > 0 ? (
          <ul data-testid="saved-analyses" className="grid gap-x-8 lg:grid-cols-2">
            {data.analysed.slice(0, 4).map(({ game, review }) => (
              <GameRow key={game.id} game={game} review={review} analysed />
            ))}
          </ul>
        ) : (
          <NotEnough>Nothing analysed yet. Finished game reviews are listed here.</NotEnough>
        )}
      </Card>
    </div>
  )
}

/** The user's own games without a review, which no accuracy or finding includes. */
function Waiting({ games }: { games: StoredGame[] }) {
  return (
    <section aria-labelledby="waiting-title" className="panel overflow-hidden max-xl:order-4" data-testid="not-analysed">
      <div className="flex items-baseline justify-between gap-3 px-4 py-2">
        <h2 id="waiting-title" className="text-base font-semibold">
          Not analysed yet
        </h2>
        <span className="text-[0.8125rem] text-muted">{plural(games.length, 'game')}</span>
      </div>
      <ul className="divide-y divide-line border-t border-line">
        {games.slice(0, 3).map((game) => (
          <li key={game.id} className="flex items-center justify-between gap-3 px-4 py-1.5 text-[0.8125rem]">
            <span className="min-w-0 truncate">
              <span className="text-muted">vs </span>
              {opponentOf(game)?.name}
              <span className="text-muted">, {formatDate(game.playedAt)}</span>
            </span>
            <Link to={`/analysis?game=${encodeURIComponent(game.id)}&review`} aria-label={`Review the game vs ${opponentOf(game)?.name}, ${formatDate(game.playedAt)}`} className={buttonClass('secondary', 'sm')}>
              Review
            </Link>
          </li>
        ))}
      </ul>
      <p className="border-t border-line px-4 py-2 text-[0.75rem] text-muted">Accuracy and your plan leave these out.</p>
    </section>
  )
}

function GuestHome({ signedIn }: { signedIn: boolean }) {
  return (
    <div className="workbench">
      <div className="space-y-6">
        <header>
          <h1 className="display max-w-[22ch] text-[1.75rem] sm:text-[2.125rem]">Find out where your games are decided</h1>
          <p className="mt-2 max-w-[56ch] text-sm text-muted">
            Stockfish grades each move and shows a stronger line. The numbers you will see here come only from your own games and practice.{!signedIn && ' No account needed; your data stays on this device.'}
          </p>
        </header>
        <QuickAnalysis />
        <GuestSteps />
        <NextUp steps={PRACTICE} title="Practise without any games" />
      </div>
      <section className="scratchboard" aria-labelledby="board-title">
        <div className="mb-2 flex items-baseline justify-between gap-2">
          <h2 id="board-title" className="text-base font-semibold">
            Practice board
          </h2>
          <span className="text-[0.8125rem] text-muted">Moves aren’t saved</span>
        </div>
        <Suspense fallback={<Skeleton className="aspect-square w-full" />}>
          <HeroBoard />
        </Suspense>
      </section>
    </div>
  )
}
