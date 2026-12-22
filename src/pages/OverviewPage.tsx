import { BookOpen, Brain, Crosshair, Puzzle, ScanSearch, Trophy } from 'lucide-react'
import { useMemo } from 'react'
import { Link, useNavigate } from 'react-router'
import { GameRow } from '@/components/GameRow'
import { GuestSteps } from '@/components/home/GuestSteps'
import { NextUp } from '@/components/home/NextUp'
import { practiceStreak } from '@/components/home/practice'
import { QuickAnalysis } from '@/components/home/QuickAnalysis'
import { Summary } from '@/components/home/Summary'
import { AccuracyCard, more, PerformanceCard, RatingHistoryCard } from '@/components/home/Trends'
import type { Step } from '@/components/home/types'
import { Week } from '@/components/home/Week'
import { NotEnough } from '@/components/reports/common'
import { Card, Loading } from '@/components/ui'
import { useAccount, useCollection } from '@/contexts/AccountContext'
import { SPEED_LABELS } from '@/features/chess/library'
import { isDue } from '@/features/openings/repertoire'
import { puzzleProgress } from '@/features/puzzles/level'
import { accuracyTrend, byOpening, bySpeed, ownGames, results, reviewByGame } from '@/features/stats/aggregate'
import { weaknesses } from '@/features/stats/insights'
import { describeSources, ratingHistories, recentAnalyses } from '@/features/stats/reports'
import { ENDGAMES } from '@/features/training/endgames'
import { mistakeExercises } from '@/features/training/mistakes'
import { dayKey, plural } from '@/utils'

export default function OverviewPage() {
  const { user } = useAccount()
  const navigate = useNavigate()
  const games = useCollection('games')
  const reviews = useCollection('reviews')
  const attempts = useCollection('attempts')
  const lines = useCollection('repertoire')
  const sessions = useCollection('sessions')
  const data = useMemo(() => {
    if (!games || !reviews || !attempts || !lines || !sessions) return null
    const recent = [...games].sort((a, b) => (b.playedAt || 0) - (a.playedAt || 0))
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
      analysed: recentAnalyses(games, reviews),
      own,
      overall: results(own),
      trend,
      puzzles: puzzleProgress(attempts),
      attempts: attempts.length,
      // A puzzle solved again is still one puzzle.
      solved: new Set(attempts.filter((item) => item.solved).map((item) => item.puzzleId)).size,
      unassigned: recent.filter((game) => !game.userSide),
      dailyDone: attempts.some((item) => item.mode === 'daily' && dayKey(item.attemptedAt) === dayKey()),
      due: lines.filter((line) => isDue(line)).length,
      mistakes,
      solvedMistakes: solvedMistakes.size,
      endgamesDone: doneEndgames.size,
      nextEndgame: ENDGAMES.find((item) => !doneEndgames.has(item.id)),
      practice,
      histories: ratingHistories(own),
      speeds: bySpeed(own, map, SPEED_LABELS),
      openings: byOpening(own, map),
      insights: weaknesses(games, reviews, attempts).slice(0, 3),
      started: games.length + attempts.length + lines.length + sessions.length > 0,
    }
  }, [attempts, games, lines, reviews, sessions])
  if (!data) return <Loading />

  // Estimates are rough and say so. They come from how many items are waiting, not from a model.
  const steps: (Step & { show: boolean })[] = [
    { id: 'daily', show: !data.dailyDone, to: '/puzzles?mode=daily', title: 'Solve the daily puzzle', note: data.puzzles.dailyStreak ? `${plural(data.puzzles.dailyStreak, 'day')} in a row so far` : 'A new one every day', minutes: 3, icon: Puzzle },
    { id: 'openings', show: data.due > 0, to: '/training?section=openings', title: 'Drill your openings', note: `${plural(data.due, 'line')} due`, minutes: Math.min(15, Math.max(2, data.due * 2)), icon: BookOpen },
    { id: 'mistakes', show: data.mistakes > 0, to: '/training?section=mistakes', title: 'Fix your own mistakes', note: `${plural(data.mistakes, 'position')} from analysed games`, minutes: Math.min(15, Math.max(3, data.mistakes)), icon: Crosshair },
    { id: 'endgame', show: Boolean(data.nextEndgame), to: `/training?section=endgames&id=${data.nextEndgame?.id}`, title: `Endgame: ${data.nextEndgame?.name}`, note: data.nextEndgame?.goal === 'win' ? 'Win it against Stockfish' : 'Hold the draw against Stockfish', minutes: 8, icon: Trophy },
    { id: 'calc', show: true, to: '/training?section=calculation', title: 'Calculate a line', note: 'In your head, then compare', minutes: 6, icon: Brain },
  ]
  const unanalysed = data.recent.filter((game) => game.userSide && !data.map.has(game.id))
  // Until a first analysis exists, analysing is the most useful thing to do: it feeds everything else.
  const review: Step | null =
    unanalysed[0] && data.map.size === 0
      ? { id: 'review', to: `/analysis?game=${encodeURIComponent(unanalysed[0].id)}`, title: 'Review your latest game', note: 'See where it was decided', icon: ScanSearch }
      : null
  const list = [...(review ? [review] : []), ...steps.filter((item) => item.show)].slice(0, 4)

  if (!data.started) {
    return (
      <div className="space-y-4">
        <header>
          <h1 className="display text-2xl">Find out where your games are decided</h1>
          <p className="mt-1 text-sm text-muted">
            Analysis, puzzles and training from your own games.{!user && ' No account needed; your data stays on this device.'}
          </p>
        </header>
        <QuickAnalysis />
        <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
          <GuestSteps />
          <NextUp steps={list} title="Practise without any games" />
        </div>
      </div>
    )
  }

  const firstName = user?.name?.split(' ')[0]
  const openGame = (id: string) => void navigate(`/analysis?game=${encodeURIComponent(id)}`)

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h1 className="display text-2xl">{firstName ? `Welcome back, ${firstName}` : 'Overview'}</h1>
        <p className="text-sm text-muted">
          {plural(data.recent.length, 'game')} saved, {plural(data.analysed.length, 'game')} analysed
          {unanalysed[0] && (
            <>
              {' · '}
              <Link to={`/analysis?game=${encodeURIComponent(unanalysed[0].id)}`} className={more}>
                Analyse the latest
              </Link>
            </>
          )}
        </p>
      </header>

      <QuickAnalysis />

      <Summary
        overall={data.overall}
        sources={describeSources(data.own)}
        unassigned={data.unassigned.length}
        unassignedId={data.unassigned[0]?.id}
        accuracy={data.trend.at(-1)?.average ?? null}
        reviewed={data.trend.length}
        level={data.attempts ? data.puzzles.level : null}
        solved={data.solved}
        streak={practiceStreak(data.practice)}
      />

      <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div className="min-w-0 space-y-4">
          <Card title="Recent games" action={data.recent.length > 0 ? <Link to="/library" className={more}>All games</Link> : undefined}>
            {data.recent.length > 0 ? (
              <ul data-testid="recent-games">
                {data.recent.slice(0, 6).map((game) => (
                  <GameRow key={game.id} game={game} review={data.map.get(game.id)} />
                ))}
              </ul>
            ) : (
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
            )}
          </Card>
          <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
            <RatingHistoryCard histories={data.histories} />
            <AccuracyCard trend={data.trend} onOpen={openGame} />
          </div>
          <PerformanceCard title="By time control" first="Time control" rows={data.speeds} to="/statistics" empty="Unavailable until a game with your side known is saved." />
          <PerformanceCard title="Most played openings" first="Opening" rows={data.openings} to="/statistics?tab=openings" empty="Unavailable until a game with a recognised opening and your side is saved." />
        </div>

        <div className="grid min-w-0 grid-cols-1 items-start gap-4 md:grid-cols-2 xl:grid-cols-1">
          <NextUp steps={list} title="Train next" />
          <Card title="Recent analyses">
            {data.analysed.length > 0 ? (
              <ul data-testid="saved-analyses">
                {data.analysed.slice(0, 4).map(({ game, review }) => (
                  <GameRow key={game.id} game={game} review={review} analysed />
                ))}
              </ul>
            ) : (
              <NotEnough>Nothing analysed yet. Finished game reviews are listed here.</NotEnough>
            )}
          </Card>
          {data.insights.length > 0 && (
            <Card title="Insights from your games">
              <ul data-testid="insights">
                {data.insights.map((item) => (
                  <li key={item.id} className="border-b border-line py-2.5 first:pt-0 last:border-0 last:pb-0">
                    <p className="text-sm font-medium">{item.title}</p>
                    <p className="mt-0.5 text-[0.8125rem] text-muted">{item.detail}</p>
                    <Link to={item.action.to} className={more}>
                      {item.action.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </Card>
          )}
          <Week
            practice={data.practice}
            lines={[
              { label: 'Endgames done', value: `${data.endgamesDone} of ${ENDGAMES.length}`, to: '/training?section=endgames' },
              { label: 'Mistakes fixed', value: data.mistakes ? `${data.solvedMistakes}, ${data.mistakes} open` : String(data.solvedMistakes), to: '/training?section=mistakes' },
              { label: 'Opening lines due', value: String(data.due), to: '/training?section=openings' },
            ]}
          />
        </div>
      </div>
    </div>
  )
}
