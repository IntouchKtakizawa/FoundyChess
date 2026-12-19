import { useMemo } from 'react'
import { Link, useSearchParams } from 'react-router'
import { CalculationTrainer } from '@/components/training/CalculationTrainer'
import { EndgameTrainer } from '@/components/training/EndgameTrainer'
import { MistakeReview } from '@/components/training/MistakeReview'
import { OpeningDrill } from '@/components/training/OpeningDrill'
import { buttonClass, Loading, PageHeader, ProgressBar, Section } from '@/components/ui'
import { useCollection } from '@/contexts/AccountContext'
import { isDue } from '@/features/openings/repertoire'
import { PUZZLE_THEMES } from '@/features/puzzles/data'
import { byTheme } from '@/features/stats/aggregate'
import { MINIMUM, weaknesses } from '@/features/stats/insights'
import { ENDGAMES } from '@/features/training/endgames'
import { mistakeExercises } from '@/features/training/mistakes'
import { plural } from '@/utils'

const SECTIONS = {
  calculation: { title: 'Calculation', intro: 'See the whole line before you touch a piece, then check it against the solution and the engine.', view: CalculationTrainer },
  endgames: { title: 'Endgames', intro: `${ENDGAMES.length} positions every player meets, against Stockfish.`, view: EndgameTrainer },
  openings: { title: 'Opening drill', intro: 'Play your saved lines from memory. Lines you know come back less often.', view: OpeningDrill },
  mistakes: { title: 'Your mistakes', intro: 'Positions from your own reviewed games. Find what you missed.', view: MistakeReview },
} as const
type SectionId = keyof typeof SECTIONS

export default function TrainingPage() {
  const [params] = useSearchParams()
  const id = params.get('section')
  if (!id || !Object.hasOwn(SECTIONS, id)) return <Overview />
  const { title, intro, view: View } = SECTIONS[id as SectionId]
  return (
    <>
      <PageHeader
        title={title}
        intro={intro}
        actions={
          <Link to="/training" className={buttonClass('ghost')}>
            All training
          </Link>
        }
      />
      <View />
    </>
  )
}

function Overview() {
  const games = useCollection('games')
  const reviews = useCollection('reviews')
  const attempts = useCollection('attempts')
  const lines = useCollection('repertoire')
  const sessions = useCollection('sessions')
  const data = useMemo(() => {
    if (!games || !reviews || !attempts || !lines || !sessions) return null
    const solvedMistakes = new Set(sessions.filter((item) => item.kind === 'mistake' && item.success).map((item) => item.refId))
    const mistakes = mistakeExercises(games, reviews, sessions)
    const calculation = sessions.filter((item) => item.kind === 'calculation')
    const endgames = new Set(sessions.filter((item) => item.kind === 'endgame' && item.success).map((item) => item.refId))
    return {
      themes: new Map(byTheme(attempts).map((row) => [row.id, row])),
      insights: weaknesses(games, reviews, attempts),
      rows: [
        {
          id: 'calculation',
          value: calculation.length ? calculation.filter((item) => item.success).length / calculation.length : 0,
          note: calculation.length ? `${calculation.filter((item) => item.success).length} of ${calculation.length} lines complete` : 'Not started',
        },
        { id: 'endgames', value: ENDGAMES.filter((item) => endgames.has(item.id)).length / ENDGAMES.length, note: `${ENDGAMES.filter((item) => endgames.has(item.id)).length} of ${ENDGAMES.length} lessons complete` },
        {
          id: 'openings',
          value: lines.length ? lines.filter((line) => !isDue(line)).length / lines.length : 0,
          note: lines.length ? `${lines.filter((line) => isDue(line)).length} of ${plural(lines.length, 'line')} due` : 'No saved lines',
        },
        {
          id: 'mistakes',
          value: mistakes.length ? mistakes.filter((item) => solvedMistakes.has(item.id)).length / mistakes.length : 0,
          note: mistakes.length ? `${mistakes.filter((item) => solvedMistakes.has(item.id)).length} of ${mistakes.length} solved` : 'Review a game to collect these',
        },
      ] as { id: SectionId; value: number; note: string }[],
    }
  }, [attempts, games, lines, reviews, sessions])
  if (!data) return <Loading />

  return (
    <>
      <PageHeader title="Training" intro="Practice built around your own games." />
      <div className="grid items-start gap-x-8 gap-y-7 lg:grid-cols-[minmax(0,1fr)_minmax(0,24rem)]">
        <div className="space-y-7">
          <ul className="panel divide-y divide-line" data-testid="training-sections">
            {data.rows.map((row) => (
              <li key={row.id}>
                <Link to={`/training?section=${row.id}`} className="grid gap-x-6 gap-y-2 px-5 py-4 hover:bg-raised sm:grid-cols-[minmax(0,1fr)_12rem]">
                  <span>
                    <span className="block font-semibold">{SECTIONS[row.id].title}</span>
                    <span className="block text-sm text-muted">{SECTIONS[row.id].intro}</span>
                  </span>
                  <span className="self-center">
                    <ProgressBar value={row.value} label={`${SECTIONS[row.id].title} progress`} />
                    <span className="mt-1.5 block text-[0.8125rem] text-muted">{row.note}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          <Section title="Weaknesses in your play">
            {data.insights.length ? (
              <ul className="space-y-3" data-testid="insights">
                {data.insights.map((item) => (
                  <li key={item.id} className="border-l-2 border-accent pl-4">
                    <p className="font-semibold">{item.title}</p>
                    <p className="mt-0.5 text-sm text-muted">{item.detail}</p>
                    <Link to={item.action.to} className="mt-1 inline-block py-1 text-sm font-medium text-accent-text underline underline-offset-4">
                      {item.action.label}
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="max-w-prose text-sm text-muted">
                Nothing stands out so far. A pattern is only reported once there is enough to go on: {MINIMUM.totalAttempts} puzzles, {MINIMUM.reviewedGames} reviewed games, or {MINIMUM.openingGames} games in one opening.
              </p>
            )}
          </Section>
        </div>
        <Section title="Tactics by theme">
          <ul className="panel divide-y divide-line">
            {PUZZLE_THEMES.map((theme) => {
              const row = data.themes.get(theme.id)
              return (
                <li key={theme.id}>
                  <Link to={`/puzzles?theme=${theme.id}`} className="flex min-h-11 items-center justify-between gap-3 px-4 py-2 text-sm hover:bg-raised">
                    <span>{theme.label}</span>
                    <span className="text-[0.8125rem] text-muted">{row ? `${row.solved} of ${row.attempts} first try` : 'Not tried'}</span>
                  </Link>
                </li>
              )
            })}
          </ul>
        </Section>
      </div>
    </>
  )
}
