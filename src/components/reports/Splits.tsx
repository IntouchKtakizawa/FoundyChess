import { Hourglass, Infinity as InfinityIcon, Mail, Timer, Zap, type LucideIcon } from 'lucide-react'
import { useState } from 'react'
import { buttonClass, Card, IconTile } from '@/components/ui'
import { SOURCE_LABELS, SPEED_LABELS } from '@/features/chess/library'
import type { ImportedRating } from '@/features/stats/aggregate'
import type { SideRow } from '@/features/stats/reports'
import type { Speed } from '@/types'
import { cx, plural } from '@/utils'
import { GroupTable, NotEnough, ResultBar } from './common'
import { percent, type Data } from './model'

const SPEED_ICONS: Record<Speed, LucideIcon> = { bullet: Zap, blitz: Zap, rapid: Timer, classical: Hourglass, correspondence: Mail, untimed: InfinityIcon }

function SideTile({ row }: { row: SideRow }) {
  const white = row.side === 'w'
  return (
    <li className="panel-well p-3.5">
      <div className="flex flex-wrap items-center gap-2.5">
        <span aria-hidden className={cx('size-7 shrink-0 rounded-full border-2 shadow-[0_2px_0_rgb(0_0_0/0.4)]', white ? 'border-line-strong bg-[#f2ead8]' : 'border-line-strong bg-[#1a1a1a]')} />
        <p className="font-semibold">{white ? 'White' : 'Black'}</p>
        <p className="ml-auto text-[0.8125rem] text-muted">{row.games ? plural(row.games, 'game') : 'No finished games'}</p>
      </div>
      <p className="stat-num mt-3 text-[2.25rem]">{percent(row.score)}</p>
      <p className="mt-1.5 text-[0.8125rem] text-muted">of the points</p>
      <ResultBar row={row} thin className="mt-3" />
      <p className="mt-2 text-[0.8125rem] text-muted">
        {row.win}W {row.draw}D {row.loss}L · accuracy {row.accuracy === null ? 'unavailable' : row.accuracy.toFixed(1)}
      </p>
    </li>
  )
}

export function ColourCard({ data }: { data: Data }) {
  return (
    <Card title="White and Black" eyebrow="By colour" className="flex flex-col">
      <ul className="grid flex-1 grid-cols-2 gap-3">
        {data.sides.map((row) => (
          <SideTile key={row.side} row={row} />
        ))}
      </ul>
    </Card>
  )
}

export function SpeedCard({ data }: { data: Data }) {
  const [asTable, setAsTable] = useState(false)
  return (
    <Card title="By time control" eyebrow="Pace" className="flex flex-col">
      {!data.speeds.length ? (
        <NotEnough>No games in this selection.</NotEnough>
      ) : asTable ? (
        <GroupTable rows={data.speeds} first="Time control" />
      ) : (
        <ul className="grid flex-1 auto-rows-fr gap-3">
          {data.speeds.map((row) => (
            <li key={row.key} className="panel-well flex flex-col justify-center p-3.5">
              <div className="flex items-center gap-2.5">
                <IconTile icon={SPEED_ICONS[row.key as Speed] ?? Timer} hue="play" size="sm" />
                <p className="truncate text-sm font-semibold">{row.label}</p>
                <p className="ml-auto text-[0.8125rem] text-muted">{plural(row.games, 'game')}</p>
              </div>
              <div className="mt-2.5 flex items-end justify-between gap-3">
                <div>
                  <p className="stat-num text-[2.25rem]">{percent(row.score)}</p>
                  <p className="mt-1.5 text-[0.8125rem] text-muted">of the points</p>
                </div>
                <p className="pb-0.5 text-right text-[0.8125rem] text-muted">
                  {row.win}W {row.draw}D {row.loss}L<br />
                  accuracy {row.accuracy === null ? 'unavailable' : row.accuracy.toFixed(1)}
                </p>
              </div>
              <ResultBar row={row} thin className="mt-3" />
            </li>
          ))}
        </ul>
      )}
      {data.speeds.length > 0 && (
        <button type="button" className={buttonClass('ghost', 'sm', 'mt-2')} onClick={() => setAsTable((value) => !value)}>
          {asTable ? 'Show cards' : 'Show as table'}
        </button>
      )}
    </Card>
  )
}

/** First and latest rating as each site wrote them. Sites are not comparable, so each gets its own card. */
export function ImportedRatings({ ratings }: { ratings: ImportedRating[] }) {
  return (
    <Card title="Imported ratings" eyebrow="From your games">
      {ratings.length ? (
        <>
          <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {ratings.map((row) => {
              const change = row.latest - row.first
              return (
                <li key={row.source + row.speed} className="panel-well p-3.5">
                  <p className="text-[0.8125rem] text-muted">
                    {SOURCE_LABELS[row.source]} · {SPEED_LABELS[row.speed]}
                  </p>
                  <p className="stat-num mt-2 text-[1.75rem]">{row.latest}</p>
                  <p className="mt-1.5 text-[0.8125rem] text-muted">
                    First {row.first} · <span className={change > 0 ? 'text-pos' : change < 0 ? 'text-neg' : undefined}>{change > 0 ? '+' : change < 0 ? '−' : '±'}{Math.abs(change)}</span> over {plural(row.games, 'game')}
                  </p>
                </li>
              )
            })}
          </ul>
          <p className="mt-3 text-[0.8125rem] text-faint">As written by each site in your imported games. Ratings from different sites cannot be compared.</p>
        </>
      ) : (
        <NotEnough>Games imported from Lichess or Chess.com bring their ratings here.</NotEnough>
      )}
    </Card>
  )
}
