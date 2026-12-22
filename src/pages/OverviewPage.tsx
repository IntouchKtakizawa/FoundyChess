import { BookOpen, Brain, Crosshair, Lightbulb, Puzzle, ScanSearch, Trophy } from 'lucide-react'
import { useMemo } from 'react'
import { Link } from 'react-router'
import { GameCard } from '@/components/games/GameCard'
import { GuestSteps } from '@/components/home/GuestSteps'
import { HeroBoard } from '@/components/home/HeroBoard'
import { RatingCard, ResultsCard, WeekCard } from '@/components/home/FormCards'
import { HomeHero } from '@/components/home/HomeHero'
import { OpeningShelf } from '@/components/home/OpeningShelf'
import { ProgressTiles } from '@/components/home/ProgressTiles'
import { TrainNext } from '@/components/home/TrainNext'
import type { Step } from '@/components/home/types'
import { buttonClass, Card, IconTile, Loading } from '@/components/ui'
import { useAccount, useCollection } from '@/contexts/AccountContext'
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
import { dayKey, plural } from '@/utils'

const DAY = 86_400_000
const more = 'text-sm font-medium text-accent-text underline underline-offset-4'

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
  const steps: (Step & { show: boolean })[] = [
    { id: 'daily', show: !data.dailyDone, to: '/puzzles?mode=daily', title: 'Solve the daily puzzle', note: data.puzzles.dailyStreak ? `${plural(data.puzzles.dailyStreak, 'day')} in a row so far` : 'A new one every day', minutes: 3, icon: Puzzle, hue: 'puzzle' },
    { id: 'openings', show: data.due > 0, to: '/training?section=openings', title: 'Drill your openings', note: `${plural(data.due, 'line')} due`, minutes: Math.min(15, Math.max(2, data.due * 2)), icon: BookOpen, hue: 'open' },
    { id: 'mistakes', show: data.mistakes > 0, to: '/training?section=mistakes', title: 'Fix your own mistakes', note: `${plural(data.mistakes, 'position')} from reviewed games`, minutes: Math.min(15, Math.max(3, data.mistakes)), icon: Crosshair, hue: 'analysis' },
    { id: 'endgame', show: Boolean(data.nextEndgame), to: `/training?section=endgames&id=${data.nextEndgame?.id}`, title: `Endgame: ${data.nextEndgame?.name}`, note: data.nextEndgame?.goal === 'win' ? 'Win it against Stockfish' : 'Hold the draw against Stockfish', minutes: 8, icon: Trophy, hue: 'train' },
    { id: 'calc', show: true, to: '/training?section=calculation', title: 'Calculate a line', note: 'In your head, then compare', minutes: 6, icon: Brain, hue: 'train' },
  ]
  const unreviewed = data.recent.filter((game) => game.userSide && !data.map.has(game.id))
  const list = steps.filter((item) => item.show).slice(0, 4)
  // Until a first review exists, reviewing is the most useful thing to do: it feeds everything else.
  const first = unreviewed[0] && data.map.size === 0 ? { id: 'review', to: `/analysis?game=${encodeURIComponent(unreviewed[0].id)}`, title: 'Review your latest game', note: 'See where it was decided', icon: ScanSearch, hue: 'analysis' as const } : null
  const action: Step = first ?? list[0]!
  const firstName = user?.name?.split(' ')[0]
  const accounts = savedAccounts()
  const hasOpenings = data.own.some((game) => game.opening)

  if (!data.started) {
    return (
      <div className="workbench">
        <GuestSteps />
        <section className="scratchboard panel" aria-labelledby="board-title">
          <header className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 id="board-title" className="display text-lg">Practice board</h2>
            <span className="text-xs text-muted">Moves aren’t saved</span>
          </header>
          <HeroBoard />
        </section>
        <TrainNext steps={list} title="Start practicing" />
      </div>
    )
  }

  return (
    <div className="space-y-4 sm:space-y-5">
      <HomeHero name={data.player.name} source={data.player.source} firstName={firstName} unreviewed={unreviewed.length} action={action} />

      <div className="dashboard-metrics stagger grid md:grid-cols-2 xl:grid-cols-3">
        <RatingCard player={data.player} series={data.series.points} speed={data.series.speed} accounts={accounts} />
        <ResultsCard overall={data.overall} strip={data.strip} accuracy={data.accuracy} brilliants={data.brilliants} reviewed={data.map.size > 0} />
        <WeekCard practice={data.practice} sessions={data.sessionsThisWeek} />
      </div>

      <div className="grid items-start gap-4 sm:gap-5 xl:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
        <div className="min-w-0 space-y-4 sm:space-y-5">
          <TrainNext steps={list} title="Train next" eyebrow="From your own data" />
          {hasOpenings && (
            <Card title="Your openings" eyebrow="Most played" action={<Link to="/statistics?tab=openings" className={more}>All openings</Link>}>
              <OpeningShelf games={data.own} book={book} />
            </Card>
          )}
          {data.recent.length > 0 && (
            <Card title="Recent games" action={<Link to="/library" className={more}>Game library</Link>}>
              <ul className="grid gap-2" data-testid="recent-games">
                {data.recent.slice(0, 5).map((game) => (
                  <GameCard key={game.id} game={game} review={data.map.get(game.id)} detailed={false} />
                ))}
              </ul>
            </Card>
          )}
          {data.analysed.length > 0 && (
            <Card title="Saved analyses">
              <ul className="grid gap-2" data-testid="saved-analyses">
                {data.analysed.slice(0, 4).map((game) => (
                  <GameCard key={game.id} game={game} review={data.map.get(game.id)} detailed={false} />
                ))}
              </ul>
            </Card>
          )}
        </div>

        <div className="min-w-0 space-y-4 sm:space-y-5">
          <Card title="Latest game" eyebrow={data.recent[0] ? 'Replay it' : undefined}>
            <div className="mx-auto max-w-[30rem] xl:max-w-none">
              <HeroBoard key={data.recent[0]?.id ?? 'empty'} game={data.recent[0]} review={data.recent[0] && data.map.get(data.recent[0].id)} />
            </div>
          </Card>
          <ProgressTiles
            level={data.attempts ? data.puzzles.level : null}
            endgames={data.endgamesDone}
            endgameTotal={ENDGAMES.length}
            solved={data.solvedMistakes}
            openMistakes={data.mistakes}
            due={data.due}
          />
          {data.insights.length > 0 && (
            <Card title="Insights from your games">
              <ul className="grid gap-2.5" data-testid="insights">
                {data.insights.map((item) => (
                  <li key={item.id} className="panel-well flex gap-3 p-3">
                    <IconTile icon={Lightbulb} hue="puzzle" size="sm" />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold">{item.title}</p>
                      <p className="mt-0.5 text-[0.8125rem] text-muted">{item.detail}</p>
                      <Link to={item.action.to} className={buttonClass('primary', 'sm', 'mt-2.5')}>
                        {item.action.label}
                      </Link>
                    </div>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>
      </div>
    </div>
  )
}
