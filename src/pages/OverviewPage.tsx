import { ArrowRight, Import, ScanSearch } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router'
import { GameRow } from '@/components/GameRow'
import { BoardControls } from '@/components/board/BoardControls'
import { ChessBoard } from '@/components/board/ChessBoard'
import { buttonClass, Loading, Section } from '@/components/ui'
import { useAccount, useCollection } from '@/contexts/AccountContext'
import { parsePgn } from '@/features/chess/pgn'
import { createTree, lineEnd, ROOT } from '@/features/chess/tree'
import { START_FEN } from '@/features/chess/position'
import { isDue } from '@/features/openings/repertoire'
import { puzzleProgress } from '@/features/puzzles/level'
import { accuracyTrend, ownGames, results, reviewByGame } from '@/features/stats/aggregate'
import { ENDGAMES } from '@/features/training/endgames'
import { mistakeExercises } from '@/features/training/mistakes'
import { useBook } from '@/hooks/useBook'
import { useGameTree } from '@/hooks/useGameTree'
import type { Side, StoredGame, StoredReview } from '@/types'
import { dayKey, plural } from '@/utils'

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
      mistakes: mistakeExercises(games, reviews, sessions).filter((item) => !solvedMistakes.has(item.id)).length,
      nextEndgame: ENDGAMES.find((item) => !doneEndgames.has(item.id)),
      sessionsThisWeek: sessions.filter((item) => item.at > Date.now() - 7 * 86_400_000).length,
      started: games.length + attempts.length + lines.length + sessions.length > 0,
    }
  }, [attempts, games, lines, reviews, sessions])
  if (!data) return <Loading />

  const next = [
    { show: !data.dailyDone, to: '/puzzles?mode=daily', title: 'Solve the daily puzzle', note: data.puzzles.dailyStreak ? `${plural(data.puzzles.dailyStreak, 'day')} in a row so far` : 'A new one every day' },
    { show: data.due > 0, to: '/training?section=openings', title: 'Drill your openings', note: `${plural(data.due, 'line')} due` },
    { show: data.mistakes > 0, to: '/training?section=mistakes', title: 'Fix your own mistakes', note: `${plural(data.mistakes, 'position')} from reviewed games` },
    { show: Boolean(data.nextEndgame), to: `/training?section=endgames&id=${data.nextEndgame?.id}`, title: `Endgame: ${data.nextEndgame?.name}`, note: data.nextEndgame?.goal === 'win' ? 'Win it against Stockfish' : 'Hold the draw against Stockfish' },
    { show: true, to: '/training?section=calculation', title: 'Calculate a line', note: 'In your head, then compare' },
  ]
    .filter((item) => item.show)
    .slice(0, 4)
  const firstName = user?.name?.split(' ')[0]

  return (
    <>
      <div className="grid items-start gap-x-10 gap-y-8 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
        <div className="lg:order-last">
          <HeroBoard key={data.recent[0]?.id ?? 'empty'} game={data.recent[0]} review={data.recent[0] && data.map.get(data.recent[0].id)} />
        </div>
        <div className="space-y-8">
          <header>
            <h1 className="display text-3xl leading-tight text-balance sm:text-4xl">
              {data.started ? `Welcome back${firstName ? `, ${firstName}` : ''}` : 'Find out where your games are decided'}
            </h1>
            {!data.started && (
              <p className="mt-3 max-w-prose text-muted">
                Import a game and Stockfish reviews every move on your device. You see what each one cost, what was better, and what to practice next.
              </p>
            )}
            <div className="mt-5 flex flex-wrap gap-2.5">
              <Link to="/analysis" className={buttonClass('primary')}>
                <ScanSearch size={16} aria-hidden />
                Quick analysis
              </Link>
              <Link to="/import" className={buttonClass('secondary')}>
                <Import size={16} aria-hidden />
                Import games
              </Link>
            </div>
          </header>

          {data.started && (
            <section aria-label="Performance" data-testid="performance">
              <dl className="grid grid-cols-2 gap-y-5 border-y border-line py-4 sm:grid-cols-4">
                <Figure label={data.overall.games ? `points from ${plural(data.overall.games, 'game')}` : 'no finished games'} value={data.overall.score === null ? '–' : `${Math.round(data.overall.score * 100)}%`} />
                <Figure label="recent accuracy" value={data.accuracy === null ? '–' : data.accuracy.toFixed(1)} />
                <Figure label="puzzle level" value={data.attempts ? String(data.puzzles.level) : '–'} />
                <Figure label="sessions this week" value={String(data.sessionsThisWeek)} />
              </dl>
              <Link to="/statistics" className="mt-2 inline-block py-1 text-sm font-medium text-accent-text underline underline-offset-4">
                All statistics
              </Link>
            </section>
          )}

          <Section title={data.started ? 'Continue training' : 'Or start practicing'}>
            <ul className="divide-y divide-line border-y border-line">
              {next.map((item) => (
                <li key={item.to}>
                  <Link to={item.to} className="group flex min-h-14 items-center gap-4 py-2 hover:text-accent-text">
                    <span className="min-w-0 flex-1">
                      <span className="block font-medium">{item.title}</span>
                      <span className="block text-sm text-muted">{item.note}</span>
                    </span>
                    <ArrowRight size={18} aria-hidden className="text-faint group-hover:text-accent-text" />
                  </Link>
                </li>
              ))}
            </ul>
          </Section>
        </div>
      </div>

      {data.recent.length > 0 && (
        <div className="mt-10 grid gap-x-10 gap-y-8 xl:grid-cols-2">
          <Section title="Recent games" action={<MoreLink />}>
            <ul className="panel overflow-hidden" data-testid="recent-games">
              {data.recent.slice(0, 5).map((game) => (
                <GameRow key={game.id} game={game} review={data.map.get(game.id)} />
              ))}
            </ul>
          </Section>
          <Section title="Saved analyses">
            {data.analysed.length ? (
              <ul className="panel overflow-hidden" data-testid="saved-analyses">
                {data.analysed.slice(0, 5).map((game) => (
                  <GameRow key={game.id} game={game} review={data.map.get(game.id)} />
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted">Open a game and start a review. Its results are saved here.</p>
            )}
          </Section>
        </div>
      )}
    </>
  )
}

const MoreLink = () => (
  <Link to="/library" className="text-sm font-medium text-accent-text underline underline-offset-4">
    Game library
  </Link>
)

function Figure({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col-reverse justify-end">
      <dt className="text-[0.8125rem] text-muted">{label}</dt>
      <dd className="display text-2xl">{value}</dd>
    </div>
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
