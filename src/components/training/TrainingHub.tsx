import { ArrowRight, Check, ChevronRight, Flame, Puzzle, Sparkles, type LucideIcon } from 'lucide-react'
import { useEffect, useMemo } from 'react'
import { Link } from 'react-router'
import { Badge, buttonClass, EmptyState, hueStyle, IconTile, Loading, ProgressBar, Ring, Section, type Hue } from '@/components/ui'
import { EmptyArt } from '@/components/ui/ChessArt'
import { useCollection } from '@/contexts/AccountContext'
import { isDue } from '@/features/openings/repertoire'
import { PUZZLE_THEMES } from '@/features/puzzles/data'
import { puzzleProgress, puzzlesToRetry } from '@/features/puzzles/level'
import { byTheme } from '@/features/stats/aggregate'
import { MINIMUM, weaknesses } from '@/features/stats/insights'
import { ENDGAMES } from '@/features/training/endgames'
import { mistakeExercises } from '@/features/training/mistakes'
import { cx, dayKey, plural } from '@/utils'
import { SECTIONS, type SectionId } from './sections'

const DAY = 86_400_000

interface Step {
  id: string
  icon: LucideIcon
  hue: Hue
  title: string
  detail: string
  to: string
  action: string
  state: 'todo' | 'done' | 'idle'
}

/** The whole overview, computed from stored data only. */
export function TrainingHub() {
  const games = useCollection('games')
  const reviews = useCollection('reviews')
  const attempts = useCollection('attempts')
  const lines = useCollection('repertoire')
  const sessions = useCollection('sessions')

  useEffect(() => {
    const before = document.title
    document.title = 'Training | FoundyChess'
    return () => {
      document.title = before
    }
  }, [])

  const data = useMemo(() => {
    if (!games || !reviews || !attempts || !lines || !sessions) return null
    const solvedMistakes = new Set(sessions.filter((item) => item.kind === 'mistake' && item.success).map((item) => item.refId))
    const mistakes = mistakeExercises(games, reviews, sessions)
    const mistakesLeft = mistakes.filter((item) => !solvedMistakes.has(item.id)).length
    const calculation = sessions.filter((item) => item.kind === 'calculation')
    const calculationWon = calculation.filter((item) => item.success).length
    const endgamesDone = new Set(sessions.filter((item) => item.kind === 'endgame' && item.success).map((item) => item.refId))
    const nextEndgame = ENDGAMES.find((item) => !endgamesDone.has(item.id))
    const due = lines.filter((line) => isDue(line)).length
    const progress = puzzleProgress(attempts)
    const retry = puzzlesToRetry(attempts).length
    const today = dayKey()
    const dailyDone = attempts.some((attempt) => attempt.mode === 'daily' && dayKey(attempt.attemptedAt) === today)

    // Practice days: any puzzle attempt or training session.
    const counts = new Map<string, number>()
    for (const time of [...attempts.map((item) => item.attemptedAt), ...sessions.map((item) => item.at)]) counts.set(dayKey(time), (counts.get(dayKey(time)) ?? 0) + 1)
    const now = Date.now()
    const week = Array.from({ length: 7 }, (_, index) => {
      const time = now - (6 - index) * DAY
      const key = dayKey(time)
      return { key, count: counts.get(key) ?? 0, today: key === today, narrow: new Date(time).toLocaleDateString(undefined, { weekday: 'narrow' }), long: new Date(time).toLocaleDateString(undefined, { weekday: 'long' }) }
    })
    let streak = 0
    for (let back = counts.has(today) ? 0 : 1; counts.has(dayKey(now - back * DAY)); back += 1) streak += 1

    const steps: Step[] = [
      dailyDone
        ? { id: 'daily', icon: Puzzle, hue: 'puzzle', title: 'Daily puzzle', detail: 'Solved or tried today.', to: '/puzzles?mode=daily', action: 'Open', state: 'done' }
        : { id: 'daily', icon: Puzzle, hue: 'puzzle', title: 'Daily puzzle', detail: 'One shared puzzle a day. Keeps your streak alive.', to: '/puzzles?mode=daily', action: 'Solve it', state: 'todo' },
    ]
    if (retry) steps.push({ id: 'retry', icon: Puzzle, hue: 'puzzle', title: `${plural(retry, 'puzzle')} to retry`, detail: 'Puzzles you failed and have not solved since.', to: '/puzzles?mode=retry', action: 'Retry', state: 'todo' })
    steps.push(
      !lines.length
        ? { id: 'openings', icon: SECTIONS.openings.icon, hue: 'open', title: 'Opening drill', detail: 'No saved lines yet. Save one in the explorer.', to: '/openings', action: 'Open explorer', state: 'idle' }
        : due
          ? { id: 'openings', icon: SECTIONS.openings.icon, hue: 'open', title: `${plural(due, 'line')} due`, detail: 'Play them from memory before they fade.', to: '/training?section=openings', action: 'Drill', state: 'todo' }
          : { id: 'openings', icon: SECTIONS.openings.icon, hue: 'open', title: 'Opening lines', detail: 'Nothing due today.', to: '/training?section=openings', action: 'Practise early', state: 'done' },
      !mistakes.length
        ? { id: 'mistakes', icon: SECTIONS.mistakes.icon, hue: 'report', title: 'Your mistakes', detail: 'None collected yet. Review one of your games.', to: '/library', action: 'Choose a game', state: 'idle' }
        : mistakesLeft
          ? { id: 'mistakes', icon: SECTIONS.mistakes.icon, hue: 'report', title: `${plural(mistakesLeft, 'mistake')} to redo`, detail: 'Positions from your own games where a better move existed.', to: '/training?section=mistakes', action: 'Review', state: 'todo' }
          : { id: 'mistakes', icon: SECTIONS.mistakes.icon, hue: 'report', title: 'Your mistakes', detail: 'All collected mistakes are solved.', to: '/training?section=mistakes', action: 'Open', state: 'done' },
      nextEndgame
        ? { id: 'endgames', icon: SECTIONS.endgames.icon, hue: 'train', title: nextEndgame.name, detail: `Next endgame lesson. ${endgamesDone.size} of ${ENDGAMES.length} complete.`, to: `/training?section=endgames&id=${nextEndgame.id}`, action: 'Start', state: 'idle' }
        : { id: 'endgames', icon: SECTIONS.endgames.icon, hue: 'train', title: 'Endgames', detail: `All ${ENDGAMES.length} lessons complete.`, to: '/training?section=endgames', action: 'Open', state: 'done' },
    )

    const modes: { id: SectionId; value: number; note: string }[] = [
      { id: 'calculation', value: calculation.length ? calculationWon / calculation.length : 0, note: calculation.length ? `${calculationWon} of ${calculation.length} lines complete` : 'Not started' },
      { id: 'endgames', value: endgamesDone.size / ENDGAMES.length, note: `${endgamesDone.size} of ${ENDGAMES.length} lessons complete` },
      { id: 'openings', value: lines.length ? (lines.length - due) / lines.length : 0, note: lines.length ? `${due} of ${plural(lines.length, 'line')} due` : 'No saved lines' },
      { id: 'mistakes', value: mistakes.length ? (mistakes.length - mistakesLeft) / mistakes.length : 0, note: mistakes.length ? `${mistakes.length - mistakesLeft} of ${mistakes.length} solved` : 'Review a game to collect these' },
    ]
    return {
      steps,
      modes,
      week,
      streak,
      progress,
      themes: new Map(byTheme(attempts).map((row) => [row.id, row])),
      insights: weaknesses(games, reviews, attempts),
      attempts: attempts.length,
      reviews: reviews.length,
    }
  }, [attempts, games, lines, reviews, sessions])
  if (!data) return <Loading />

  const todo = data.steps.filter((step) => step.state === 'todo')
  const lead = todo[0]

  return (
    <div className="space-y-7">
      <section className="panel-hero p-5 sm:p-7">
        <div aria-hidden className="lattice pointer-events-none absolute inset-0 -z-10" />
        <div className="relative flex flex-wrap items-center justify-between gap-x-8 gap-y-6">
          <div className="min-w-0 flex-1 basis-96">
            <p className="eyebrow text-accent-text">Today</p>
            <h1 className="display mt-1 text-[2.25rem] sm:text-[3rem]">Training</h1>
            <p className="mt-2 max-w-lg text-pretty text-muted">
              {todo.length ? `${plural(todo.length, 'thing')} waiting, starting with ${lead!.title.toLowerCase()}.` : 'Nothing is due. Puzzles and endgame lessons are always open.'}
            </p>
            <div className="mt-5 flex flex-wrap items-center gap-3">
              <Link to={lead?.to ?? '/puzzles'} className={buttonClass('primary', 'lg')}>
                {lead ? (lead.id === 'daily' ? 'Solve the daily puzzle' : lead.action) : 'Solve puzzles'}
                <ArrowRight size={18} aria-hidden />
              </Link>
              {lead && (
                <Link to="/puzzles" className={buttonClass('secondary', 'lg')}>
                  Free puzzles
                </Link>
              )}
            </div>
          </div>
          <div aria-hidden className="hidden shrink-0 md:block">
            <EmptyArt kind="training" className="h-44" />
          </div>
        </div>
        <Week week={data.week} streak={data.streak} />
      </section>

      <Section title="Today’s plan">
        <ol className="panel divide-y divide-line" data-testid="training-plan">
          {data.steps.map((step) => (
            <li key={step.id}>
              <Link to={step.to} className="group grid min-h-16 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3.5 px-4 py-3 transition-colors first:rounded-t-2xl last:rounded-b-2xl hover:bg-raised sm:px-5">
                <span className="relative">
                  <IconTile icon={step.icon} hue={step.hue} size="md" solid={step.state === 'todo'} />
                  {step.state === 'done' && (
                    <span aria-hidden className="absolute -right-1 -bottom-1 flex size-4 items-center justify-center rounded-full bg-pos text-on-accent ring-2 ring-surface">
                      <Check size={10} strokeWidth={3.5} />
                    </span>
                  )}
                </span>
                <span className="min-w-0">
                  <span className="block font-semibold">{step.title}</span>
                  <span className="block text-sm text-muted">{step.detail}</span>
                </span>
                <span className="flex items-center gap-1.5 text-sm font-semibold">
                  {step.state === 'done' && <span className="sr-only">Done. </span>}
                  {step.state === 'todo' ? (
                    <span className="tactile cta rounded-lg px-3 py-1.5">{step.action}</span>
                  ) : (
                    <>
                      <span className="text-muted group-hover:text-text">{step.action}</span>
                      <ChevronRight size={16} aria-hidden className="text-faint transition-transform group-hover:translate-x-0.5" />
                    </>
                  )}
                </span>
              </Link>
            </li>
          ))}
        </ol>
      </Section>

      <Section title="Train">
        <ul className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3" data-testid="training-sections">
          <li className="col-span-2">
            <PuzzleCard progress={data.progress} />
          </li>
          {data.modes.map((mode) => (
            <li key={mode.id}>
              <ModeCard id={mode.id} value={mode.value} note={mode.note} />
            </li>
          ))}
        </ul>
      </Section>

      <div className="grid items-start gap-7 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
        <Section title="Weaknesses in your play">
          {data.insights.length ? (
            <ul className="space-y-3" data-testid="insights">
              {data.insights.map((item) => (
                <li key={item.id} className="panel border-l-[3px] border-l-accent p-4">
                  <p className="font-semibold">{item.title}</p>
                  <p className="mt-0.5 text-sm text-muted">{item.detail}</p>
                  <Link to={item.action.to} className="mt-2 inline-flex min-h-10 items-center gap-1.5 text-sm font-semibold text-accent-text">
                    {item.action.label}
                    <ArrowRight size={15} aria-hidden />
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState icon={Sparkles} title="Nothing stands out so far">
              <p>
                A pattern is only reported once there is enough to go on: {MINIMUM.totalAttempts} puzzles, {MINIMUM.reviewedGames} reviewed games, or {MINIMUM.openingGames} games in one opening.
              </p>
              <div className="mx-auto mt-4 grid max-w-xs gap-3 text-left">
                <Gauge label="Puzzles attempted" value={data.attempts} goal={MINIMUM.totalAttempts} />
                <Gauge label="Games reviewed" value={data.reviews} goal={MINIMUM.reviewedGames} />
              </div>
            </EmptyState>
          )}
        </Section>
        <Section title="Tactics by theme">
          <ul className="grid grid-cols-2 gap-2.5">
            {PUZZLE_THEMES.map((theme) => {
              const row = data.themes.get(theme.id)
              return (
                <li key={theme.id}>
                  <Link to={`/puzzles?theme=${theme.id}`} className="panel card-link flex min-h-14 flex-col justify-center gap-1.5 px-3.5 py-2.5">
                    <span className="flex flex-col gap-0.5 sm:flex-row sm:items-baseline sm:justify-between sm:gap-2">
                      <span className="text-sm font-semibold">{theme.label}</span>
                      <span className="text-[0.75rem] text-muted">{row?.attempts ? `${row.solved} of ${row.attempts}` : 'Not tried'}</span>
                    </span>
                    {row?.attempts ? <ProgressBar value={row.solved / row.attempts} label={`${theme.label}, solved first try`} /> : null}
                  </Link>
                </li>
              )
            })}
          </ul>
        </Section>
      </div>
    </div>
  )
}

function Gauge({ label, value, goal }: { label: string; value: number; goal: number }) {
  return (
    <div className="mb-1">
      <div className="mb-1 flex justify-between text-[0.8125rem]">
        <span className="text-muted">{label}</span>
        <span className="font-semibold">
          {Math.min(value, goal)} of {goal}
        </span>
      </div>
      <ProgressBar value={Math.min(1, value / goal)} label={label} />
    </div>
  )
}

function Week({ week, streak }: { week: { key: string; count: number; today: boolean; narrow: string; long: string }[]; streak: number }) {
  return (
    <div className="relative mt-6 flex flex-wrap items-center justify-between gap-x-8 gap-y-4 border-t border-(--hero-line) pt-5">
      <div className="flex items-center gap-2.5">
        <span aria-hidden className={cx('flex size-10 items-center justify-center rounded-xl', streak ? 'bg-accent-soft text-accent-text' : 'bg-well text-faint')}>
          <Flame size={22} />
        </span>
        <p>
          <span className="stat-num text-[1.75rem]">{streak}</span>
          <span className="ml-1.5 text-sm text-muted">{streak === 1 ? 'day of practice' : 'days of practice in a row'}</span>
        </p>
      </div>
      <ol aria-label="Practice this week, oldest first" className="flex gap-2.5">
        {week.map((day) => (
          <li key={day.key} className="flex flex-col items-center gap-1">
            <span
              className={cx(
                'flex size-9 items-center justify-center rounded-[11px] text-on-accent',
                day.count ? 'bg-[linear-gradient(180deg,var(--hl),var(--accent))] shadow-[0_2px_0_var(--accent-deep)]' : 'bg-well shadow-[inset_0_1px_3px_rgb(0_0_0/0.35)]',
                day.today && 'ring-2 ring-accent/70 ring-offset-2 ring-offset-transparent',
              )}
            >
              {day.count > 0 && <Check size={15} strokeWidth={3.2} aria-hidden />}
              <span className="sr-only">
                {day.long}: {day.count ? plural(day.count, 'exercise') : 'no practice'}
              </span>
            </span>
            <span aria-hidden className={cx('text-[0.6875rem] font-semibold', day.today ? 'text-accent-text' : 'text-faint')}>
              {day.narrow}
            </span>
          </li>
        ))}
      </ol>
    </div>
  )
}

function PuzzleCard({ progress }: { progress: ReturnType<typeof puzzleProgress> }) {
  const rate = progress.rated ? progress.solved / progress.rated : 0
  return (
    <section aria-label="Puzzles" className="panel relative isolate flex h-full flex-wrap items-center justify-between gap-5 overflow-hidden p-5 sm:p-6" style={hueStyle('puzzle')}>
      <div aria-hidden className="pointer-events-none absolute -top-16 -left-10 -z-10 size-64 rounded-full bg-[radial-gradient(closest-side,color-mix(in_srgb,var(--hue)_22%,transparent),transparent)]" />
      <div className="min-w-0 flex-1 basis-64">
        <div className="flex items-center gap-3">
          <IconTile icon={Puzzle} hue="puzzle" size="lg" solid />
          <div>
            <p className="eyebrow">Tactics</p>
            <h3 className="display text-xl">Puzzles</h3>
          </div>
        </div>
        <div className="mt-5 flex flex-wrap items-end gap-x-5 gap-y-3">
          <div>
            <p className="eyebrow">Puzzle level</p>
            <p className="stat-num mt-1.5 text-[3rem] text-(--hue)">{progress.level}</p>
          </div>
          <div className="pb-1.5">
            <Ring value={rate} size={56} stroke={6} label="First-try solve rate" tone="pos">
              <span className="text-[0.75rem]">{progress.rated ? `${Math.round(rate * 100)}%` : '–'}</span>
            </Ring>
          </div>
          <p className="pb-1.5 text-[0.8125rem] leading-snug text-muted">
            {progress.rated ? `${progress.solved} of ${progress.rated} solved first try` : 'No puzzle tried yet'}
            <br />
            {progress.streak > 0 ? <Badge tone="gold" className="mt-1">{progress.streak} in a row</Badge> : 'Streak starts with the next first-try solve'}
          </p>
        </div>
        <div className="mt-5 flex flex-wrap gap-2.5">
          <Link to="/puzzles" className={buttonClass('primary', 'md')}>
            Solve puzzles
          </Link>
          <Link to="/puzzles?mode=daily" className={buttonClass('secondary', 'md')}>
            Daily puzzle
          </Link>
        </div>
      </div>
      <div aria-hidden className="hidden sm:block">
        <EmptyArt kind="puzzles" className="h-36" />
      </div>
    </section>
  )
}

function ModeCard({ id, value, note }: { id: SectionId; value: number; note: string }) {
  const meta = SECTIONS[id]
  return (
    <Link to={`/training?section=${id}`} className="panel card-link group flex h-full flex-col gap-3 p-4 sm:p-5" style={hueStyle(meta.hue)}>
      <span className="flex items-start justify-between gap-3">
        <IconTile icon={meta.icon} hue={meta.hue} size="lg" solid />
        <Ring value={value} size={52} stroke={6} label={`${meta.title} progress`}>
          <span className="text-[0.6875rem]">{Math.round(value * 100)}%</span>
        </Ring>
      </span>
      <span>
        <span className="display block text-lg">{meta.title}</span>
        <span className="mt-1 block text-sm text-muted">{meta.short}</span>
      </span>
      <span className="mt-auto flex items-center justify-between gap-2 border-t border-line pt-3 text-[0.8125rem]">
        <span className="text-muted">{note}</span>
        <ArrowRight size={16} aria-hidden className="text-(--hue) transition-transform group-hover:translate-x-0.5" />
      </span>
    </Link>
  )
}
