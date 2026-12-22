import { Link } from 'react-router'
import { buttonClass, Card } from '@/components/ui'
import { EmptyArt } from '@/components/ui/ChessArt'
import type { timeUse } from '@/features/stats/reports'
import { plural } from '@/utils'
import { Figure, MeterRow, NotEnough } from './common'
import { percent } from './model'

export function TimeTab({ use }: { use: ReturnType<typeof timeUse> }) {
  if (!use.withClocks) {
    return (
      <Card>
        <div className="flex flex-wrap items-center gap-x-8 gap-y-3">
          <EmptyArt kind="reports" />
          <div className="max-w-xl">
            <NotEnough>
              None of the {plural(use.total, 'game')} in this selection carries clock times. Lichess and Chess.com imports do; PGN files only when they contain clock comments. This report is unavailable, not zero.
            </NotEnough>
            <Link to="/import" className={buttonClass('primary', 'md', 'mt-3')}>
              Import games
            </Link>
          </div>
        </div>
      </Card>
    )
  }
  const slowest = Math.max(1, ...use.perMove.map((row) => row.seconds))
  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <Card title="Average time per move" eyebrow="Where your clock goes">
        <ul className="space-y-3.5" data-testid="time-per-move">
          {use.perMove.map((row) => (
            <MeterRow key={row.label} cols="grid-cols-[8.5rem_minmax(0,1fr)_4rem]" label={row.label} share={row.moves ? row.seconds / slowest : 0} color="var(--accent)" value={row.moves ? `${row.seconds.toFixed(1)} s` : '–'} />
          ))}
        </ul>
        <p className="mt-4 text-[0.8125rem] text-faint">
          {use.withClocks} of {plural(use.total, 'game')} carry clock times.
        </p>
      </Card>
      <Card title="Short on time" eyebrow="Clock under 10% of the start">
        <dl className="grid grid-cols-3 gap-4">
          <Figure label="Games" value={String(use.lowTime.games)} note="in time trouble" />
          <Figure label="Score then" value={percent(use.lowTime.scoreLow)} tone={use.lowTime.scoreLow !== null && use.lowTime.scoreOther !== null && use.lowTime.scoreLow < use.lowTime.scoreOther ? 'neg' : undefined} />
          <Figure label="Score otherwise" value={percent(use.lowTime.scoreOther)} tone="pos" />
        </dl>
      </Card>
    </div>
  )
}
