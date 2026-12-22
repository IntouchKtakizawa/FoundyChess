import { ChevronRight } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Segmented, Select } from '@/components/ui'
import { moveLabel } from '@/features/analysis/commentary'
import { DISPLAY_INFO, DISPLAY_ORDER, displayKind, type DisplayKind } from '@/features/analysis/display'
import { isSerious } from '@/features/analysis/method'
import { advice, consistency, largestSwings, missedChances, openingSummary, phaseAccuracy, PHASES, strongestMoves, SUMMARY_RULES } from '@/features/analysis/summary'
import { formatScore } from '@/features/engine/score'
import { PHASE_LABELS } from '@/features/stats/aggregate'
import type { ReviewedMove, Side, StoredReview } from '@/types'
import { ClassIcon } from './ClassIcon'
import { keyMoments, NO_FILTER, passes, type MomentFilter } from './moments'

const SIDES = ['w', 'b'] as const
const SIDE_NAME: Record<Side, string> = { w: 'White', b: 'Black' }

interface Selectable {
  onSelect: (ply: number) => void
  currentPly: number
}

/** Accuracy in each phase and the consistency score, side by side. A dash means the game is too short to say. */
export function PhaseTable({ review }: { review: StoredReview }) {
  const rows = useMemo(() => {
    const phases = { w: phaseAccuracy(review, 'w'), b: phaseAccuracy(review, 'b') }
    return [
      ...PHASES.map((phase) => ({ label: PHASE_LABELS[phase], values: SIDES.map((side) => phases[side][phase]?.toFixed(1) ?? null) })),
      { label: 'Consistency', values: SIDES.map((side) => consistency(review, side)?.toString() ?? null) },
    ]
  }, [review])
  return (
    <section aria-labelledby="phase-title">
      <h3 id="phase-title" className="mb-1.5 text-sm font-semibold">
        Accuracy by phase
      </h3>
      <table className="w-full text-sm" data-testid="phase-table">
        <thead>
          <tr className="text-[0.75rem] text-muted">
            <th className="pb-1 text-left font-medium">
              <span className="sr-only">Measure</span>
            </th>
            <th className="w-16 pb-1 text-right font-medium">White</th>
            <th className="w-16 pb-1 text-right font-medium">Black</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.label} className="border-t border-line">
              <th scope="row" className="py-1 text-left font-normal">
                {row.label}
              </th>
              {row.values.map((value, index) => (
                <td key={index} className="py-1 text-right font-mono">
                  {value ?? (
                    <span className="text-muted" title="Too few moves to measure">
                      <span aria-hidden>–</span>
                      <span className="sr-only">not available</span>
                    </span>
                  )}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {rows.some((row) => row.values.includes(null)) && (
        <p className="mt-1.5 text-[0.8125rem] text-muted">
          A dash means too few moves: a phase needs {SUMMARY_RULES.minPhaseMoves} choices, consistency {SUMMARY_RULES.minConsistencyMoves}.
        </p>
      )}
    </section>
  )
}

type View = 'critical' | 'key' | 'swings' | 'missed' | 'best'

const VIEWS: Record<View, { label: string; title: string; empty: string }> = {
  critical: { label: 'Critical', title: 'Critical moments', empty: 'No single move changed the course of this game.' },
  key: { label: 'All', title: 'All key moments', empty: 'No mistakes, blunders, brilliant or great moves.' },
  swings: { label: 'Swings', title: 'Largest evaluation swings', empty: 'The evaluation never moved sharply.' },
  missed: { label: 'Missed', title: 'Missed opportunities', empty: 'No clear chance was let go.' },
  best: { label: 'Best', title: 'Strongest moves', empty: 'No move stood out as hard to find.' },
}

/** One list at a time: the turning points, the sharpest swings, the chances let go and the best finds. */
export function Moments({ review, onSelect, currentPly, filter = NO_FILTER, onFilter }: { review: StoredReview; filter?: MomentFilter; /** Offers the filters by side and class. */ onFilter?: (filter: MomentFilter) => void } & Selectable) {
  const [view, setView] = useState<View>('critical')
  const kinds = useMemo(() => {
    const present = keyMoments(review).map(displayKind)
    return DISPLAY_ORDER.map((kind) => ({ kind, count: present.filter((item) => item === kind).length })).filter(({ count }) => count > 0)
  }, [review])
  const all = useMemo(() => {
    const plain = (move: ReviewedMove) => ({
      move,
      detail: `${DISPLAY_INFO[displayKind(move)].label}${move.missedMateIn ? `, missed mate in ${move.missedMateIn}` : isSerious(move.classification) && move.bestSan ? `, better was ${move.bestSan}` : ''}`,
    })
    if (view === 'swings') {
      return largestSwings(review).map(({ move, before }) => ({ move, detail: `${DISPLAY_INFO[displayKind(move)].label}, ${formatScore(before)} to ${formatScore(move.score)}` }))
    }
    if (view === 'missed') return missedChances(review).map(plain)
    if (view === 'best') return strongestMoves(review).map(plain)
    if (view === 'key') return keyMoments(review).map(plain)
    return review.critical.flatMap((ply) => (review.moves[ply - 1] ? [plain(review.moves[ply - 1]!)] : []))
  }, [review, view])
  const items = all.filter(({ move }) => passes(move, filter))
  return (
    <section aria-labelledby="moments-title" className="space-y-2">
      <h3 id="moments-title" className="text-sm font-semibold">
        {VIEWS[view].title}
      </h3>
      <Segmented label="Moments to list" value={view} onChange={setView} options={(Object.keys(VIEWS) as View[]).map((value) => ({ value, label: VIEWS[value].label }))} />
      {onFilter && (
        <div className="flex flex-wrap items-center gap-2">
          <Segmented
            label="Side"
            className="min-w-44 flex-1"
            value={filter.side ?? 'both'}
            onChange={(side) => onFilter({ ...filter, side: side === 'both' ? null : side })}
            options={[{ value: 'both', label: 'Both' }, ...SIDES.map((side) => ({ value: side, label: SIDE_NAME[side] }))]}
          />
          <Select label="Class" hideLabel className="min-w-36 flex-1" value={filter.kind ?? ''} onChange={(event) => onFilter({ ...filter, kind: (event.target.value || null) as DisplayKind | null })}>
            <option value="">Any class</option>
            {kinds.map(({ kind, count }) => (
              <option key={kind} value={kind}>
                {DISPLAY_INFO[kind].label} ({count})
              </option>
            ))}
          </Select>
        </div>
      )}
      {!items.length && <p className="text-sm text-muted">{all.length ? 'Nothing in this list matches the filter.' : VIEWS[view].empty}</p>}
      <ul className="divide-y divide-line/70 border-y border-line empty:hidden">
        {items.map(({ move, detail }) => {
          const kind = displayKind(move)
          return (
            <li key={move.ply}>
              <button
                type="button"
                aria-current={move.ply === currentPly}
                onClick={() => onSelect(move.ply)}
                title={DISPLAY_INFO[kind].meaning}
                className="flex w-full items-center gap-2.5 px-1.5 py-1.5 text-left text-sm transition-colors hover:bg-raised aria-[current=true]:bg-accent-soft pointer-coarse:min-h-11"
              >
                <ClassIcon kind={kind} size={20} />
                <span className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2">
                  <span className="font-mono font-semibold">
                    {move.fenBefore.split(' ')[5]}
                    {move.side === 'w' ? '.' : '…'} {move.san}
                  </span>
                  <span className="min-w-0 truncate text-[0.8125rem] text-muted">{detail}</span>
                </span>
                <ChevronRight size={15} aria-hidden className="shrink-0 text-faint" />
              </button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

export function OpeningReport({ review, opening, onSelect }: { review: StoredReview; /** Undefined while the opening names are not loaded. */ opening: { eco: string; name: string } | null | undefined } & Pick<Selectable, 'onSelect'>) {
  const { theoryPlies, leftBook, last } = useMemo(() => openingSummary(review), [review])
  return (
    <section aria-labelledby="opening-title" className="text-sm">
      <h3 id="opening-title" className="mb-1.5 font-semibold">
        Opening
      </h3>
      <p>
        {opening ? (
          <>
            <span className="mr-2 font-mono text-[0.8125rem] text-muted">{opening.eco}</span>
            {opening.name}
          </>
        ) : (
          <span className="text-muted">{opening === null ? 'No named opening matches these moves.' : 'Opening names are not available.'}</span>
        )}
      </p>
      <p className="mt-1 text-muted">
        {theoryPlies > 0 ? `The first ${theoryPlies === 1 ? 'half-move' : `${theoryPlies} half-moves`} followed named theory.` : 'No move was marked as named theory.'}
        {last && ` The evaluation was ${formatScore(last.score)} after ${moveLabel(last.fenBefore, last.san)}, the last move of the opening phase.`}
      </p>
      {leftBook && (
        <button type="button" onClick={() => onSelect(leftBook.ply)} className="mt-1 rounded text-left underline decoration-line-strong underline-offset-4 hover:text-accent-text">
          Theory ended at {moveLabel(leftBook.fenBefore, leftBook.san)} ({DISPLAY_INFO[displayKind(leftBook)].label})
        </button>
      )}
    </section>
  )
}

/** Advice for the user's own side when known, otherwise for both. */
export function Recommendations({ review, userSide, onSelect }: { review: StoredReview; userSide: Side | null } & Pick<Selectable, 'onSelect'>) {
  const groups = useMemo(() => (userSide ? [userSide] : SIDES).map((side) => ({ side, items: advice(review, side), moves: review.moves.filter((move) => move.side === side && move.weight > 0).length })), [review, userSide])
  return (
    <section aria-labelledby="advice-title" className="text-sm" data-testid="recommendations">
      <h3 id="advice-title" className="mb-1.5 font-semibold">
        What to work on
      </h3>
      <div className="space-y-3">
        {groups.map(({ side, items, moves }) => (
          <div key={side}>
            {!userSide && <p className="mb-1 text-[0.8125rem] font-medium text-muted">{SIDE_NAME[side]}</p>}
            {items.length ? (
              <ul className="space-y-1.5">
                {items.map((item) => (
                  <li key={item.id} className="border-l-2 border-line-strong pl-2.5">
                    {item.text}
                    {item.ply !== undefined && (
                      <button type="button" onClick={() => onSelect(item.ply!)} className="ml-1.5 rounded text-[0.8125rem] text-accent-text underline underline-offset-4">
                        Show move<span className="sr-only">: {item.text}</span>
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-muted">{moves === 0 ? 'Too few moves to say.' : 'No move in this game points to a particular weakness.'}</p>
            )}
          </div>
        ))}
      </div>
    </section>
  )
}
