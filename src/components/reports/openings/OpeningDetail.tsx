import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { MiniBoard } from '@/components/board/MiniBoard'
import { buttonClass } from '@/components/ui'
import { useCollection } from '@/contexts/AccountContext'
import { formatTimeControl, SOURCE_LABELS, userResult } from '@/features/chess/library'
import { opponentOf } from '@/features/games/view'
import type { OpeningBook } from '@/features/openings/book'
import { isDue } from '@/features/openings/repertoire'
import { openingFamily, userAccuracy } from '@/features/stats/aggregate'
import type { OpeningStats } from '@/features/stats/openings'
import { cx, formatDate, plural } from '@/utils'
import type { Data } from '../model'
import { theoryLine } from './theory'

const SHOWN = 8
const RESULT = { win: ['Won', 'text-pos'], draw: ['Drawn', 'text-muted'], loss: ['Lost', 'text-neg'] } as const

/** The games behind one row, with the position where theory ended and the ways to study it. */
export function OpeningDetail({ row, title, reviews, book }: { row: OpeningStats; title: string; reviews: Data['map']; book: OpeningBook | null }) {
  const [all, setAll] = useState(false)
  const lines = useCollection('repertoire')
  const newest = row.list[0]!
  const theory = useMemo(() => theoryLine(newest, book), [book, newest])
  const saved = (lines ?? []).filter((line) => line.side === row.side && openingFamily(line.name) === row.key.slice(2).split('|')[0])
  const due = saved.filter((line) => isDue(line)).length
  const games = all ? row.list : row.list.slice(0, SHOWN)
  return (
    <div className="grid gap-x-6 gap-y-4 py-3 whitespace-normal sm:grid-cols-[9.5rem_minmax(0,1fr)]">
      <div className="flex gap-4 sm:block">
        <MiniBoard fen={theory.fen} orientation={row.side} className="w-28 shrink-0 sm:w-full" />
        <div className="min-w-0 sm:mt-2">
          <p className="text-[0.75rem] text-muted">{theory.named ? 'Last named position of the latest game' : 'Early position of the latest game'}</p>
          <div className="mt-2 flex flex-col items-start gap-1.5">
            {theory.moves.length > 0 && (
              <Link to={`/openings?moves=${encodeURIComponent(theory.moves.join('_'))}`} className={buttonClass('secondary', 'sm')}>
                Open in explorer
              </Link>
            )}
            <Link to="/training?section=openings" className={buttonClass('ghost', 'sm')}>
              Opening trainer
            </Link>
          </div>
          <p className="mt-1.5 text-[0.75rem] text-faint">{saved.length ? `${plural(saved.length, 'saved line')} for ${row.side === 'w' ? 'White' : 'Black'}, ${due} due` : 'No line saved for training yet'}</p>
        </div>
      </div>
      <div className="min-w-0">
        <p className="font-semibold">{title}</p>
        <ul className="mt-1 divide-y divide-line" aria-label={`Games with ${title}`}>
          {games.map((game) => {
            const result = userResult(game)
            const opponent = opponentOf(game)
            const accuracy = userAccuracy(game, reviews.get(game.id))
            return (
              <li key={game.id}>
                <Link
                  to={`/analysis?game=${encodeURIComponent(game.id)}`}
                  className="grid min-h-9 grid-cols-[3.25rem_minmax(0,1fr)_auto] items-center gap-x-3 px-1 py-1 text-[0.8125rem] hover:bg-raised pointer-coarse:min-h-11 md:grid-cols-[3.25rem_minmax(0,1.2fr)_minmax(0,1fr)_7rem_6rem]"
                >
                  <span className={cx('font-semibold', result ? RESULT[result][1] : 'text-muted')}>{result ? RESULT[result][0] : 'Open'}</span>
                  <span className="truncate">
                    {opponent?.name} {opponent?.rating && <span className="text-muted tabular-nums">({opponent.rating})</span>}
                  </span>
                  <span className="truncate text-muted max-md:hidden">
                    {formatTimeControl(game.timeControl)}, {SOURCE_LABELS[game.source]}
                  </span>
                  <span className="text-right text-muted tabular-nums max-md:hidden">{accuracy === null ? 'No review' : `Accuracy ${accuracy.toFixed(1)}`}</span>
                  <span className="text-right text-muted tabular-nums">{game.playedAt > 0 ? formatDate(game.playedAt) : 'No date'}</span>
                </Link>
              </li>
            )
          })}
        </ul>
        {row.list.length > SHOWN && (
          <button type="button" className={buttonClass('ghost', 'sm', 'mt-1')} onClick={() => setAll((value) => !value)}>
            {all ? 'Show fewer' : `Show all ${row.list.length} games`}
          </button>
        )}
      </div>
    </div>
  )
}
