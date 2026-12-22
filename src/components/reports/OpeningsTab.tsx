import { useMemo, useState } from 'react'
import { Segmented, Select } from '@/components/ui'
import type { OpeningBook } from '@/features/openings/book'
import { OPENING_RULES, openingRows, openingVerdict, type OpeningRow } from '@/features/stats/openings'
import type { Side } from '@/types'
import { plural } from '@/utils'
import { percent, type Data } from './model'
import { OpeningTable } from './openings/OpeningTable'

const MINIMUMS = [1, 3, 5, 10, 20]

function Verdict({ label, row, none }: { label: string; row: OpeningRow | null; none: string }) {
  return (
    <div className="min-w-0 py-2.5 sm:px-5 sm:first:pl-0">
      <dt className="text-[0.8125rem] text-muted">{label}</dt>
      <dd className="mt-0.5 text-sm">
        {row ? (
          <>
            <span className="font-semibold">{row.name}</span> with {row.side === 'w' ? 'White' : 'Black'}: {percent(row.score)} of the points in {plural(row.games, 'game')}
          </>
        ) : (
          <span className="text-muted">{none}</span>
        )}
      </dd>
    </div>
  )
}

export function OpeningsTab({ data, book }: { data: Data; book: OpeningBook | null }) {
  const [side, setSide] = useState<Side | 'both'>('both')
  const [min, setMin] = useState<number>(OPENING_RULES.minGames)
  const all = useMemo(() => openingRows(data.own, data.map), [data])
  const rows = useMemo(() => (side === 'both' ? all : all.filter((row) => row.side === side)), [all, side])
  const verdict = useMemo(() => openingVerdict(rows, min), [min, rows])
  const least = Math.max(min, OPENING_RULES.minVerdict)
  const unnamed = data.own.filter((game) => !game.opening).length
  return (
    <section aria-labelledby="openings-title" className="panel p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="openings-title" className="display text-base">
          Openings you play
        </h2>
        <div className="flex flex-wrap items-center gap-2.5">
          <Segmented
            label="Your side"
            value={side}
            onChange={setSide}
            options={[
              { value: 'both', label: 'Both sides' },
              { value: 'w', label: 'White' },
              { value: 'b', label: 'Black' },
            ]}
          />
          <Select label="Smallest sample for an average" hideLabel value={min} onChange={(event) => setMin(Number(event.target.value))}>
            {MINIMUMS.map((value) => (
              <option key={value} value={value}>
                Averages from {plural(value, 'game')}
              </option>
            ))}
          </Select>
        </div>
      </div>
      {rows.length > 0 && (
        <dl className="my-3 grid border-y border-line sm:grid-cols-2 sm:divide-x sm:divide-line">
          <Verdict label="Strongest" row={verdict.strongest} none={`No opening with ${least} finished games scores above 50%.`} />
          <Verdict label="Needs work" row={verdict.weakest} none={`No opening with ${least} finished games scores below 50%.`} />
        </dl>
      )}
      <OpeningTable rows={rows} min={min} reviews={data.map} book={book} />
      <details className="mt-3 text-sm text-muted">
        <summary className="w-fit cursor-pointer py-2 font-medium text-text">What the columns mean</summary>
        <ul className="max-w-3xl list-disc space-y-1.5 pl-5">
          <li>Opponents: the opponent's rating minus yours in each game, averaged. Positive means stronger opponents.</li>
          <li>Accuracy, opening accuracy, after opening and theory moves come from the reviewed games counted before them. A game too short to measure one of them is left out of that average.</li>
          <li>Opening accuracy: accuracy over the opening phase, which is the first 12 moves unless an endgame comes sooner.</li>
          <li>After opening: the engine's expected score for you after the last move of that phase. 50% is level.</li>
          <li>Theory moves: the number of full moves in which every position had a named opening.</li>
          <li>Last 5: your score in the latest five games, with the change against all earlier ones. It needs ten finished games with dates.</li>
          <li>A dash means fewer than {plural(min, 'game')}. Strongest and needs work always ask for at least {OPENING_RULES.minVerdict} finished games.</li>
          {unnamed > 0 && <li>{plural(unnamed, 'game has', 'games have')} no recognized opening and {unnamed === 1 ? 'is' : 'are'} not listed.</li>}
        </ul>
      </details>
    </section>
  )
}
