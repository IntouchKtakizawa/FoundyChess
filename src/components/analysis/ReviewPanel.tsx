import { ChevronRight, ScanSearch, X } from 'lucide-react'
import { useMemo } from 'react'
import { Button, ProgressBar, Segmented } from '@/components/ui'
import { useSettings } from '@/contexts/SettingsContext'
import { DISPLAY_INFO, DISPLAY_ORDER, displayKind, type DisplayKind } from '@/features/analysis/display'
import { REVIEW_PRESETS } from '@/features/analysis/review'
import type { ReviewDepth, Side, StoredReview } from '@/types'
import { cx } from '@/utils'
import { ClassIcon } from './ClassIcon'
import type { MomentFilter } from './moments'
import { Moments, OpeningReport, PhaseTable, Recommendations } from './ReviewSummary'

interface Props {
  review: StoredReview | null
  white: string
  black: string
  plies: number
  progress: number | null
  onStart: () => void
  onCancel: () => void
  onSelect: (ply: number) => void
  currentPly: number
  /** Which side and class the list of moments shows. */
  filter: MomentFilter
  onFilter: (filter: MomentFilter) => void
  /** The opening of the whole game. Undefined while the names are not loaded. */
  opening?: { eco: string; name: string } | null
  /** The side the user played, when known. */
  userSide?: Side | null
}

export function ReviewPanel(props: Props) {
  const { review, progress, plies, onStart, onCancel } = props
  const { settings, update } = useSettings()

  if (progress !== null) {
    return (
      <div className="scroll-thin min-h-0 flex-1 space-y-3 overflow-y-auto p-4" role="status">
        <div className="flex items-baseline justify-between gap-3">
          <p className="display text-base">Reviewing {plies} moves</p>
          <p className="stat-num text-lg">{Math.round(progress * 100)}%</p>
        </div>
        <ProgressBar value={progress} label="Review progress" />
        <p className="text-sm text-muted">
          Stockfish is checking move {Math.min(plies, Math.max(1, Math.round(progress * plies)))} of {plies}. You can keep this page open and look around.
        </p>
        <Button size="sm" icon={X} onClick={onCancel}>
          Cancel
        </Button>
      </div>
    )
  }

  const preset = (
    <div className="space-y-1.5">
      <Segmented
        label="Review depth"
        value={settings.reviewDepth}
        onChange={(reviewDepth) => update({ reviewDepth })}
        options={(Object.keys(REVIEW_PRESETS) as ReviewDepth[]).map((value) => ({ value, label: REVIEW_PRESETS[value].label }))}
      />
      <p className="text-[0.8125rem] text-muted">{REVIEW_PRESETS[settings.reviewDepth].hint}</p>
    </div>
  )

  if (!review) {
    return (
      <div className="scroll-thin min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
        <div>
          <p className="display text-base">{plies ? 'Review this game' : 'Nothing to review yet'}</p>
          <p className="mt-0.5 text-sm text-muted">
            {plies ? `Stockfish grades all ${plies} moves on the board, scores the accuracy of both sides and finds the turning points, with the better move for each.` : 'Open a game or play some moves first.'}
          </p>
        </div>
        {plies > 0 && preset}
        <Button variant="primary" size="lg" icon={ScanSearch} disabled={!plies} onClick={onStart} className="w-full">
          Start review
        </Button>
        <p className="text-[0.8125rem] text-faint">Reviews run on this device and save with the game. Use Analyze to evaluate just the current position.</p>
      </div>
    )
  }
  return <ReviewResult {...props} review={review} preset={preset} />
}

function ReviewResult({ review, white, black, onStart, onSelect, currentPly, preset, filter, onFilter, opening, userSide = null }: Props & { review: StoredReview; preset: React.ReactNode }) {
  const counts = useMemo(() => {
    const out = Object.fromEntries(DISPLAY_ORDER.map((kind) => [kind, { w: 0, b: 0 }])) as Record<DisplayKind, Record<Side, number>>
    for (const move of review.moves) out[displayKind(move)][move.side] += 1
    return out
  }, [review])
  const shown = DISPLAY_ORDER.filter((kind) => counts[kind].w + counts[kind].b > 0)
  const unused = DISPLAY_ORDER.filter((kind) => counts[kind].w + counts[kind].b === 0)

  return (
    <div className="scroll-thin min-h-0 flex-1 space-y-4 overflow-y-auto p-3" data-testid="review-result">
      <div className="grid grid-cols-2 divide-x divide-line rounded-md border border-line">
        <Accuracy name={white} side="White" value={review.whiteAccuracy} />
        <Accuracy name={black} side="Black" value={review.blackAccuracy} />
      </div>
      <Moments review={review} onSelect={onSelect} currentPly={currentPly} filter={filter} onFilter={onFilter} />
      <PhaseTable review={review} />
      <OpeningReport review={review} opening={opening} onSelect={onSelect} />
      <Recommendations review={review} userSide={userSide} onSelect={onSelect} />

      <section aria-labelledby="quality-title">
        <h3 id="quality-title" className="mb-1.5 text-sm font-semibold">
          Move quality
        </h3>
        <table className="w-full text-sm">
          <caption className="sr-only">Number of moves in each class</caption>
          <thead>
            <tr className="text-[0.75rem] text-muted">
              <th className="w-14 pb-1 text-right font-medium">White</th>
              <th className="pb-1 font-medium">
                <span className="sr-only">Class</span>
              </th>
              <th className="w-14 pb-1 text-left font-medium">Black</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((kind) => (
              <tr key={kind} title={DISPLAY_INFO[kind].meaning} className="odd:bg-raised/40">
                <td className={cx('rounded-l-md py-1 pr-3 text-right font-mono font-semibold', !counts[kind].w && 'font-normal text-faint')}>{counts[kind].w}</td>
                <th scope="row" className="py-1 font-normal">
                  <span className="flex items-center justify-center gap-2">
                    <ClassIcon kind={kind} />
                    <span className="w-32 text-left">{DISPLAY_INFO[kind].label}</span>
                  </span>
                </th>
                <td className={cx('rounded-r-md py-1 pl-3 text-left font-mono font-semibold', !counts[kind].b && 'font-normal text-faint')}>{counts[kind].b}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {unused.length > 0 && <p className="mt-1.5 text-[0.8125rem] text-faint">None of: {unused.map((kind) => DISPLAY_INFO[kind].label).join(', ')}.</p>}
      </section>

      <details className="group border-t border-line pt-3 text-sm">
        <summary className="flex items-center gap-1.5 font-medium">
          <ChevronRight size={15} aria-hidden className="text-muted transition-transform group-open:rotate-90" />
          How these numbers work
        </summary>
        <div className="mt-2 space-y-2 text-muted">
          <p>
            Every position was searched to depth {review.depth} by {review.engine}. Evaluations become an expected score between 0 and 100 percent, and each move is judged by how
            much of it was given away.
          </p>
          <p>Classes and accuracy are FoundyChess estimates. They are not comparable with scores from other websites, and a deeper search can change them.</p>
          <p>Phases: endgame once neither side has more than 13 points of pieces besides pawns, otherwise opening for the first 12 moves, then middlegame. Consistency is how even the move accuracies were, not how high.</p>
        </div>
      </details>

      <details className="group border-t border-line pt-3 text-sm">
        <summary className="flex items-center gap-1.5 font-medium">
          <ChevronRight size={15} aria-hidden className="text-muted transition-transform group-open:rotate-90" />
          Review again
        </summary>
        <div className="mt-3 space-y-3">
          {preset}
          <Button size="sm" onClick={onStart}>
            Run review
          </Button>
        </div>
      </details>
    </div>
  )
}

function Accuracy({ name, side, value }: { name: string; side: string; value: number | null }) {
  return (
    <div className="flex min-w-0 items-center justify-between gap-2 px-2.5 py-1.5">
      <div className="min-w-0">
        <p className="truncate text-[0.8125rem] font-semibold" title={name}>
          {name}
        </p>
        <p className="text-[0.75rem] text-muted">
          {side} accuracy <span className="sr-only">{value ?? 'not available'}</span>
        </p>
      </div>
      <p aria-hidden className="stat-num text-xl" title={value === null ? 'Not available' : undefined}>
        {value === null ? '–' : value.toFixed(1)}
      </p>
    </div>
  )
}
