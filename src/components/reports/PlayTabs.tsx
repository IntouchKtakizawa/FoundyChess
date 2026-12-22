import { Link } from 'react-router'
import { buttonClass, Card, Ring } from '@/components/ui'
import { EmptyArt } from '@/components/ui/ChessArt'
import { plural } from '@/utils'
import { Figure, NotEnough, ResultBar } from './common'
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
