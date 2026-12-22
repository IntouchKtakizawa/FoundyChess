import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { OutcomeBar } from '@/components/ui'
import type { Results } from '@/features/stats/aggregate'
import { plural } from '@/utils'

const link = 'font-medium text-accent-text underline underline-offset-4'

function Cell({ label, value, children }: { label: string; value: string; children: ReactNode }) {
  return (
    <div className="min-w-0 bg-surface p-3 sm:px-4">
      <dt className="text-[0.8125rem] text-muted">{label}</dt>
      <dd className="stat-num mt-0.5 text-2xl">{value}</dd>
      <dd className="mt-0.5 text-[0.8125rem] text-muted">{children}</dd>
    </div>
  )
}

/** The personal headline numbers. A number that cannot be counted yet is a dash with the reason. */
export function Summary({
  overall,
  sources,
  unassigned,
  unassignedId,
  accuracy,
  reviewed,
  level,
  solved,
  streak,
}: {
  overall: Results
  /** Where the counted games came from, in words. */
  sources: string
  unassigned: number
  /** The newest of those, to open and choose the side in. */
  unassignedId?: string
  accuracy: number | null
  reviewed: number
  level: number | null
  solved: number
  streak: number
}) {
  return (
    <section aria-label="Performance" data-testid="performance" className="panel overflow-hidden">
      <dl className="grid grid-cols-2 gap-px bg-line lg:grid-cols-4">
        <Cell label="Score" value={overall.score === null ? '–' : `${Math.round(overall.score * 100)}%`}>
          {overall.games ? (
            <>
              {overall.win} won, {overall.draw} drawn, {overall.loss} lost
              <OutcomeBar win={overall.win} draw={overall.draw} loss={overall.loss} className="mt-1.5" />
            </>
          ) : (
            'No finished game with your side known'
          )}
        </Cell>
        <Cell label="Accuracy" value={accuracy === null ? '–' : accuracy.toFixed(1)}>
          {reviewed ? `Mean of the last ${Math.min(5, reviewed)} of ${plural(reviewed, 'analysed game')}` : 'Analyse a game to measure it'}
        </Cell>
        <Cell label="Puzzle level" value={level === null ? '–' : String(level)}>
          {level === null ? 'Solve a puzzle here' : `${plural(solved, 'puzzle')} solved here`}
        </Cell>
        <Cell label="Practice streak" value={streak ? plural(streak, 'day') : '–'}>
          {streak ? 'Puzzles and training done here' : 'Practise today to start one'}
        </Cell>
      </dl>
      {(sources || unassigned > 0) && (
        <p className="border-t px-3 py-2 text-[0.8125rem] text-muted sm:px-4">
          {sources && <>Games counted: {sources}. </>}
          {unassigned > 0 && (
            <>
              {plural(unassigned, 'game is', 'games are')} left out because your side is not known.{' '}
              <Link to={`/analysis?game=${encodeURIComponent(unassignedId ?? '')}`} className={link}>
                Choose your side in the latest
              </Link>
            </>
          )}
        </p>
      )}
    </section>
  )
}
