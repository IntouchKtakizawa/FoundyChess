import { useMemo } from 'react'
import { Link } from 'react-router'
import { practiceDays, practiceStreak } from '@/components/home/practice'
import { Week } from '@/components/home/Week'
import { buttonClass, PageHeader, Section, Skeleton } from '@/components/ui'
import { useCollection } from '@/contexts/AccountContext'
import { isDue } from '@/features/openings/repertoire'
import { PUZZLE_THEMES } from '@/features/puzzles/data'
import { puzzleProgress, puzzlesToRetry } from '@/features/puzzles/level'
import { byTheme } from '@/features/stats/aggregate'
import { ENDGAMES } from '@/features/training/endgames'
import { mistakeExercises, mistakeQueue } from '@/features/training/mistakes'
import { trainingPlan } from '@/features/training/recommend'
import { cx, dayKey, formatDate, plural } from '@/utils'
import { MissingList, PlanItem, PlanMethod } from './Plan'
import { SECTIONS } from './sections'

interface Drill {
  id: string
  title: string
  about: string
  /** Where it stands, from saved results only. */
  state: string
  to: string
  action: string
  /** Something is waiting today. */
  waiting?: boolean
}

export function TrainingHub() {
  const games = useCollection('games')
  const reviews = useCollection('reviews')
  const attempts = useCollection('attempts')
  const lines = useCollection('repertoire')
  const sessions = useCollection('sessions')

  const data = useMemo(() => {
    if (!games || !reviews || !attempts || !lines || !sessions) return null
    const mistakes = mistakeQueue(mistakeExercises(games, reviews, sessions), sessions)
    const waiting = mistakes.due.length + mistakes.fresh.length
    const calculation = sessions.filter((item) => item.kind === 'calculation')
    const endgamesDone = new Set(sessions.filter((item) => item.kind === 'endgame' && item.success).map((item) => item.refId))
    const lesson = ENDGAMES.find((item) => !endgamesDone.has(item.id))
    const due = lines.filter((line) => isDue(line)).length
    const nextLine = Math.min(...lines.map((line) => line.dueAt))
    const progress = puzzleProgress(attempts)
    const retry = puzzlesToRetry(attempts).length
    const dailyDone = attempts.some((attempt) => attempt.mode === 'daily' && dayKey(attempt.attemptedAt) === dayKey())
    const drills: Drill[] = [
      {
        id: 'mistakes',
        title: SECTIONS.mistakes.title,
        about: SECTIONS.mistakes.short,
        state: waiting ? `${mistakes.due.length} due, ${mistakes.fresh.length} new` : mistakes.nextAt ? `Nothing due until ${formatDate(mistakes.nextAt)}` : 'None yet. Review a game of yours',
        to: waiting || mistakes.nextAt ? '/training?section=mistakes' : '/library',
        action: waiting ? 'Review' : mistakes.nextAt ? 'Open' : 'Choose a game',
        waiting: waiting > 0,
      },
      { id: 'puzzles', title: 'Puzzles', about: 'Tactics near your level.', state: progress.rated ? `Level ${progress.level}, ${progress.solved} of ${progress.rated} solved first try` : 'No puzzle tried yet', to: '/puzzles', action: 'Solve' },
      { id: 'daily', title: 'Daily puzzle', about: 'The same one for everybody today.', state: dailyDone ? 'Done today' : 'Open today', to: '/puzzles?mode=daily', action: dailyDone ? 'Look again' : 'Solve', waiting: !dailyDone },
      ...(retry ? [{ id: 'retry', title: 'Failed puzzles', about: 'Not solved since you failed them.', state: `${retry} to retry`, to: '/puzzles?mode=retry', action: 'Retry', waiting: true }] : []),
      {
        id: 'openings',
        title: SECTIONS.openings.title,
        about: SECTIONS.openings.short,
        state: !lines.length ? 'No saved lines' : due ? `${due} of ${plural(lines.length, 'line')} due` : `Nothing due until ${formatDate(nextLine)}`,
        to: lines.length ? '/training?section=openings' : '/openings',
        action: lines.length ? 'Drill' : 'Save a line',
        waiting: due > 0,
      },
      {
        id: 'endgames',
        title: SECTIONS.endgames.title,
        about: SECTIONS.endgames.short,
        state: `${endgamesDone.size} of ${ENDGAMES.length} done${lesson ? `, next: ${lesson.name}` : ''}`,
        to: '/training?section=endgames',
        action: 'Choose',
      },
      {
        id: 'calculation',
        title: SECTIONS.calculation.title,
        about: SECTIONS.calculation.short,
        state: calculation.length ? `${calculation.filter((item) => item.success).length} of ${plural(calculation.length, 'line')} complete` : 'Not started',
        to: '/training?section=calculation',
        action: 'Calculate',
      },
    ]
    return { plan: trainingPlan({ games, reviews, attempts, lines, sessions }), drills, practice: practiceDays(attempts, sessions), themes: new Map(byTheme(attempts).map((row) => [row.id, row])) }
  }, [attempts, games, lines, reviews, sessions])
  if (!data) return <HubSkeleton />

  const { items, missing, reviewed } = data.plan
  const streak = practiceStreak(data.practice)
  return (
    <div className="space-y-5">
      <PageHeader title="Training" />
      <Section title="Your plan" action={reviewed > 0 ? <span className="text-[0.8125rem] text-muted">From {plural(reviewed, 'reviewed game')}</span> : undefined}>
        <div className="panel overflow-hidden" data-testid="training-plan">
          {items.length > 0 ? (
            <ol className="divide-y divide-line">
              {items.map((item, index) => (
                <li key={item.id}>
                  <PlanItem item={item} rank={index + 1} lead={index === 0} />
                </li>
              ))}
            </ol>
          ) : (
            <p className="px-4 py-3.5 text-sm">
              {missing.length > 0 ? 'No recommendation yet. A plan is only made from your own games and practice, and there is not enough to go on.' : 'Nothing stands out in your games and puzzles. The drills below are always open.'}
            </p>
          )}
          {missing.length > 0 && (
            <div className={cx('border-t border-line', items.length > 0 && 'bg-well')}>
              <MissingList missing={missing} />
            </div>
          )}
          <PlanMethod />
        </div>
      </Section>

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]">
        <Section title="Drills">
          <ul className="panel divide-y divide-line" data-testid="training-sections">
            {data.drills.map((drill) => (
              <li key={drill.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-0.5 px-4 py-2.5 sm:grid-cols-[minmax(0,1fr)_minmax(0,15rem)_7.5rem]">
                <span className="min-w-0">
                  <span className="block text-sm font-semibold">{drill.title}</span>
                  <span className="block text-[0.8125rem] text-muted">{drill.about}</span>
                </span>
                <span className={cx('text-[0.8125rem] tabular-nums max-sm:col-start-1', drill.waiting ? 'font-medium' : 'text-muted')}>{drill.state}</span>
                <Link to={drill.to} aria-label={`${drill.action}: ${drill.title}`} className={buttonClass('secondary', 'sm', 'max-sm:col-start-2 max-sm:row-span-2 max-sm:row-start-1')}>
                  {drill.action}
                </Link>
              </li>
            ))}
          </ul>
        </Section>
        <div className="space-y-5">
          <Section title="Tactics by theme" action={<span className="text-[0.8125rem] text-muted">Solved first try</span>}>
            <ul className="panel divide-y divide-line">
              {PUZZLE_THEMES.map((theme) => {
                const row = data.themes.get(theme.id)
                return (
                  <li key={theme.id}>
                    <Link to={`/puzzles?theme=${theme.id}`} className="grid min-h-8 grid-cols-[minmax(0,1fr)_4rem_5.5rem] items-center gap-3 px-4 py-1 text-[0.8125rem] hover:bg-raised pointer-coarse:min-h-[44px]">
                      <span className="truncate font-medium">{theme.label}</span>
                      <span aria-hidden className="h-1.5 overflow-hidden rounded-full bg-well">
                        {row && <span className="block h-full bg-muted" style={{ width: `${row.rate * 100}%` }} />}
                      </span>
                      <span className="text-right text-muted tabular-nums">{row ? `${row.solved} of ${row.attempts}` : 'Not tried'}</span>
                    </Link>
                  </li>
                )
              })}
            </ul>
          </Section>
          <Week practice={data.practice} title="Practice" note={streak ? `${plural(streak, 'day')} in a row` : undefined} />
        </div>
      </div>
    </div>
  )
}

function HubSkeleton() {
  return (
    <div role="status" className="space-y-5">
      <span className="sr-only">Loading training</span>
      <Skeleton className="h-8 w-40" />
      <div className="panel divide-y divide-line">
        {[0, 1, 2].map((row) => (
          <div key={row} className="grid gap-4 px-4 py-4 md:grid-cols-[minmax(0,1fr)_13rem]">
            <div className="space-y-2">
              <Skeleton className="h-4 w-56 max-w-full" />
              <Skeleton className="h-3 w-full max-w-xl" />
              <Skeleton className="h-3 w-2/3" />
            </div>
            <Skeleton className="h-10" />
          </div>
        ))}
      </div>
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]">
        {[6, 8].map((rows) => (
          <div key={rows} className="panel divide-y divide-line">
            {Array.from({ length: rows }, (_, row) => (
              <div key={row} className="flex justify-between gap-6 px-4 py-3">
                <Skeleton className="h-3.5 w-40" />
                <Skeleton className="h-3.5 w-20" />
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  )
}
