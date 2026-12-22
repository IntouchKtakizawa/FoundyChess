import { Link } from 'react-router'
import { buttonClass, Card, Ring } from '@/components/ui'
import { EmptyArt } from '@/components/ui/ChessArt'
import type { timeUse } from '@/features/stats/reports'
import { plural } from '@/utils'
import { Figure, MeterRow, NotEnough, ResultBar } from './common'
import { percent, type Data } from './model'

export function ConversionTab({ data }: { data: Data }) {
  const { winning, losing, reviewed } = data.conversion
  if (!reviewed) {
    return (
      <Card>
        <div className="flex flex-wrap items-center gap-x-8 gap-y-3">
          <EmptyArt kind="analysis" />
          <div className="max-w-md text-sm text-muted">
            <NotEnough>Review some of your finished games. Conversion compares the engine&apos;s view of your position with how the game ended.</NotEnough>
            <Link to="/library" className={buttonClass('primary', 'md', 'mt-3')}>
              Choose a game to review
            </Link>
          </div>
        </div>
      </Card>
    )
  }
  const converted = winning.games ? winning.won / winning.games : null
  const saved = losing.games ? losing.saved / losing.games : null
  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <Card title="Winning positions" eyebrow="Closing out">
        <div className="flex flex-wrap items-center gap-x-8 gap-y-4">
          {converted !== null && (
            <div className="text-center">
              <Ring value={converted} size={136} stroke={12} tone="pos" label="Winning positions converted">
                <span className="stat-num text-[1.75rem]">{percent(converted)}</span>
              </Ring>
              <p className="eyebrow mt-2">Converted</p>
            </div>
          )}
          <dl className="grid min-w-0 flex-1 basis-60 grid-cols-3 gap-3">
            <Figure label="Reached" value={String(winning.games)} note="games clearly better" />
            <Figure label="Won" value={String(winning.won)} tone="pos" note={`${winning.drawn} drawn`} />
            <Figure label="Thrown away" value={String(winning.lost)} tone={winning.lost ? 'neg' : undefined} note="lost from there" />
          </dl>
        </div>
        <ResultBar row={{ win: winning.won, draw: winning.drawn, loss: winning.lost }} className="mt-5" />
      </Card>
      <Card title="Losing positions" eyebrow="Fighting back">
        <div className="flex flex-wrap items-center gap-x-8 gap-y-4">
          {saved !== null && (
            <div className="text-center">
              <Ring value={saved} size={136} stroke={12} label="Losing positions saved">
                <span className="stat-num text-[1.75rem]">{percent(saved)}</span>
              </Ring>
              <p className="eyebrow mt-2">Saved</p>
            </div>
          )}
          <dl className="grid min-w-0 flex-1 basis-48 grid-cols-2 gap-3">
            <Figure label="Reached" value={String(losing.games)} note="games clearly worse" />
            <Figure label="Saved" value={String(losing.saved)} tone="pos" note="drawn or won" />
          </dl>
        </div>
      </Card>
      <p className="text-[0.8125rem] text-faint lg:col-span-2">
        Counted over {plural(reviewed, 'reviewed game')}. A position is winning or losing when Stockfish gave you at least an 80% expected score after move 10 (a 20% score for losing).
      </p>
    </div>
  )
}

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
