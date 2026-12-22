import { Link } from 'react-router'
import { buttonClass, Card } from '@/components/ui'
import { EmptyArt } from '@/components/ui/ChessArt'
import { plural } from '@/utils'
import { Facts, Legend, NotEnough, ResultBar } from './common'
import { percent, type Data } from './model'

/** Games that reached such a position before a rate is shown. */
const MINIMUM_REACHED = 5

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
  const rate = (part: number, all: number) => (all >= MINIMUM_REACHED ? percent(part / all) : '–')
  const row = { win: winning.won, draw: winning.drawn, loss: winning.lost }
  return (
    <>
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        <Card title="Winning positions">
          <Facts
            items={[
              { label: 'Converted', value: rate(winning.won, winning.games) },
              { label: 'Games clearly better', value: winning.games },
              { label: 'Lost from there', value: winning.lost, tone: winning.lost ? 'neg' : undefined },
            ]}
          />
          {winning.games > 0 && (
            <>
              <ResultBar row={row} className="mt-4" />
              <div className="mt-2">
                <Legend row={row} />
              </div>
            </>
          )}
        </Card>
        <Card title="Losing positions">
          <Facts
            items={[
              { label: 'Saved', value: rate(losing.saved, losing.games) },
              { label: 'Games clearly worse', value: losing.games },
              { label: 'Drawn or won from there', value: losing.saved, tone: losing.saved ? 'pos' : undefined },
            ]}
          />
          {losing.games > 0 && (
            <div role="img" aria-label={`${losing.saved} saved, ${losing.games - losing.saved} lost`} className="mt-4 flex h-5 gap-0.5 overflow-hidden rounded bg-well text-[0.75rem] font-semibold text-surface">
              {losing.saved > 0 && (
                <span className="flex items-center justify-center bg-pos" style={{ flex: losing.saved }}>
                  {losing.saved}
                </span>
              )}
              {losing.games > losing.saved && (
                <span className="flex items-center justify-center bg-neg" style={{ flex: losing.games - losing.saved }}>
                  {losing.games - losing.saved}
                </span>
              )}
            </div>
          )}
        </Card>
      </div>
      <p className="text-[0.8125rem] text-muted">
        Counted over {plural(reviewed, 'reviewed game')}. A position is winning or losing when Stockfish gave you at least an 80% expected score after move 10 (a 20% score for losing). One game can count on both sides. Rates need {MINIMUM_REACHED} games.
      </p>
    </>
  )
}
