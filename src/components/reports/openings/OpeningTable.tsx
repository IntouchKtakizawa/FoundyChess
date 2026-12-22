import { ArrowDown, ArrowUp, ChevronRight } from 'lucide-react'
import { Fragment, useId, useState, type ReactNode } from 'react'
import type { OpeningBook } from '@/features/openings/book'
import { enough, sortOpenings, type Mean, type OpeningRow, type OpeningSort, type OpeningStats } from '@/features/stats/openings'
import { cx, formatDate, plural } from '@/utils'
import { NotEnough, ResultBar } from '../common'
import { percent, type Data } from '../model'
import { OpeningDetail } from './OpeningDetail'

const COLUMNS: { id: OpeningSort; title: string; hint: string }[] = [
  { id: 'games', title: 'Games', hint: 'Games in this selection, unfinished ones included' },
  { id: 'score', title: 'Score', hint: 'Share of the points in finished games, a draw counts half' },
  { id: 'rating', title: 'Opponents', hint: 'Average of the opponent\'s rating minus yours, game by game' },
  { id: 'accuracy', title: 'Accuracy', hint: 'Average accuracy of your reviewed games' },
  { id: 'openingAccuracy', title: 'Opening accuracy', hint: 'Average accuracy over the opening phase of your reviewed games' },
  { id: 'after', title: 'After opening', hint: 'Average expected score after the last move of the opening phase' },
  { id: 'theory', title: 'Theory moves', hint: 'Average number of moves that stayed in named theory' },
  { id: 'form', title: 'Last 5', hint: 'Score in the last five games and the change against all earlier ones, from ten dated games' },
  { id: 'last', title: 'Last played', hint: 'Date of the latest game' },
]

const signed = (value: number) => `${value > 0 ? '+' : ''}${value}`

/** A mean that is held back, with the reason, when too few games are behind it. */
function MeanCell({ mean, min, format }: { mean: Mean; min: number; format: (value: number) => ReactNode }) {
  const value = enough(mean, min)
  return (
    <td title={value === null ? (mean.games ? `Only ${plural(mean.games, 'game')} with this value` : 'No game with this value') : `From ${plural(mean.games, 'game')}`} className={value === null ? 'text-faint' : undefined}>
      {value === null ? '–' : format(value)}
    </td>
  )
}

function Cells({ row, min }: { row: OpeningStats; min: number }) {
  return (
    <>
      <td>{row.list.length}</td>
      <td>
        <ResultBar row={row} thin className="ml-auto w-12 sm:w-24" />
        <span className="mt-1 block text-[0.75rem] leading-none text-muted">
          {row.win}/{row.draw}/{row.loss}
        </span>
      </td>
      <td className="font-semibold">{row.games >= min ? percent(row.score) : <span className="font-normal text-faint">–</span>}</td>
      <MeanCell mean={row.ratingGap} min={min} format={(value) => signed(Math.round(value))} />
      <td className="text-muted">{row.accuracy.games}</td>
      <MeanCell mean={row.accuracy} min={min} format={(value) => value.toFixed(1)} />
      <MeanCell mean={row.openingAccuracy} min={min} format={(value) => value.toFixed(1)} />
      <MeanCell mean={row.afterOpening} min={min} format={percent} />
      <MeanCell mean={row.theory} min={min} format={(value) => (value / 2).toFixed(1)} />
      <td className={row.form ? undefined : 'text-faint'} title={row.form ? `${percent(row.form.earlier)} in the games before` : 'Needs ten finished games with dates'}>
        {row.form ? (
          <>
            {percent(row.form.recent)} <span className="text-muted">({signed(Math.round(row.form.change * 100))})</span>
          </>
        ) : (
          '–'
        )}
      </td>
      <td className="text-muted">{row.lastPlayed === null ? '–' : formatDate(row.lastPlayed)}</td>
    </>
  )
}

const Dot = ({ side }: { side: 'w' | 'b' }) => <span aria-hidden className={cx('size-2.5 shrink-0 rounded-full border border-line-strong', side === 'w' ? 'bg-white' : 'bg-black')} />

/** Openings as a sortable table. A row opens to its variations and games. */
export function OpeningTable({ rows, min, reviews, book }: { rows: readonly OpeningRow[]; min: number; reviews: Data['map']; book: OpeningBook | null }) {
  const [sort, setSort] = useState<{ by: OpeningSort; down: boolean }>({ by: 'games', down: true })
  const [open, setOpen] = useState<string | null>(null)
  const [picked, setPicked] = useState<string | null>(null)
  const base = useId()
  if (!rows.length) return <NotEnough>No games with a recognized opening in this selection.</NotEnough>
  const by = (id: OpeningSort) => setSort((now) => ({ by: id, down: now.by === id ? !now.down : id !== 'name' }))
  const header = (id: OpeningSort, title: string, hint?: string) => (
    <th key={id} scope="col" aria-sort={sort.by === id ? (sort.down ? 'descending' : 'ascending') : 'none'} className={id === 'name' ? 'sticky left-0 z-1 bg-surface' : undefined}>
      <button type="button" title={hint} onClick={() => by(id)} className={cx('inline-flex min-h-8 items-center gap-1 hover:text-text pointer-coarse:min-h-11', sort.by === id && 'font-semibold text-text')}>
        {title}
        {sort.by === id && (sort.down ? <ArrowDown size={12} aria-hidden /> : <ArrowUp size={12} aria-hidden />)}
      </button>
    </th>
  )
  return (
    // The container width lets the opened games keep to the visible width while the table scrolls sideways.
    <div className="scroll-thin @container overflow-x-auto" tabIndex={0} role="group" aria-label="Results by opening">
      <table className="stats-table" data-testid="opening-table">
        <thead>
          <tr>
            {header('name', 'Opening')}
            {header('games', COLUMNS[0]!.title, COLUMNS[0]!.hint)}
            <th scope="col">
              <abbr title="Won, drawn, lost" className="no-underline">
                W/D/L
              </abbr>
            </th>
            {COLUMNS.slice(1).map((column) => (
              <Fragment key={column.id}>
                {column.id === 'accuracy' && (
                  <th scope="col" title="Games with a review. The four columns after this one rest on them">
                    Reviewed
                  </th>
                )}
                {header(column.id, column.title, column.hint)}
              </Fragment>
            ))}
          </tr>
        </thead>
        <tbody>
          {sortOpenings(rows, sort.by, sort.down, min).map((row) => {
            const expanded = open === row.key
            const detail = `${base}-${row.key.replace(/\W+/g, '-')}`
            const variation = row.variations.find((item) => item.key === picked)
            const several = row.variations.length > 1
            return (
              <Fragment key={row.key}>
                <tr>
                  <td className="sticky left-0 z-1 bg-surface">
                    <button
                      type="button"
                      aria-expanded={expanded}
                      aria-controls={expanded ? detail : undefined}
                      onClick={() => {
                        setOpen(expanded ? null : row.key)
                        setPicked(null)
                      }}
                      className="flex min-h-9 w-36 items-center gap-2 text-left hover:text-accent-text sm:w-60 pointer-coarse:min-h-11"
                    >
                      <ChevronRight size={14} aria-hidden className={cx('shrink-0 text-muted transition-transform', expanded && 'rotate-90')} />
                      <Dot side={row.side} />
                      <span className="min-w-0">
                        <span className="line-clamp-2 font-medium">{row.name}</span>
                        <span className="block text-[0.75rem] text-muted">
                          {row.side === 'w' ? 'White' : 'Black'}
                          {row.games < min && ', small sample'}
                        </span>
                      </span>
                    </button>
                  </td>
                  <Cells row={row} min={min} />
                </tr>
                {expanded &&
                  several &&
                  row.variations.map((item) => (
                    <tr key={item.key} className={cx('text-[0.8125rem]', item.key === picked && 'bg-accent-soft')}>
                      <td className="sticky left-0 z-1 bg-surface">
                        <button type="button" aria-pressed={item.key === picked} onClick={() => setPicked(item.key === picked ? null : item.key)} className="ml-6 min-h-8 w-30 text-left hover:text-accent-text sm:w-54 pointer-coarse:min-h-11">
                          <span className="line-clamp-2">{item.name}</span>
                          {item.games < min && <span className="block text-[0.75rem] text-muted">small sample</span>}
                        </button>
                      </td>
                      <Cells row={item} min={min} />
                    </tr>
                  ))}
                {expanded && (
                  <tr id={detail}>
                    <td colSpan={COLUMNS.length + 3}>
                      <div className="sticky left-0 w-[100cqw] pr-1">
                        <OpeningDetail
                          key={variation?.key ?? row.key}
                          row={variation ?? row}
                          title={`${row.name}${variation ? `: ${variation.name}` : several ? '' : row.variations[0]!.name === 'No named variation' ? '' : `: ${row.variations[0]!.name}`}`}
                          reviews={reviews}
                          book={book}
                        />
                      </div>
                    </td>
                  </tr>
                )}
              </Fragment>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
