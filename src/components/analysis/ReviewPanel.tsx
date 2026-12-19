import { ChevronRight, Info, RotateCcw, ScanSearch, X } from 'lucide-react'
import { useMemo } from 'react'
import { Button, ProgressBar, Segmented } from '@/components/ui'
import { useSettings } from '@/contexts/SettingsContext'
import { CLASS_INFO, CLASS_ORDER, isSerious } from '@/features/analysis/method'
import { REVIEW_PRESETS } from '@/features/analysis/review'
import type { MoveClass, ReviewDepth, ReviewedMove, Side, StoredReview } from '@/types'
import { cx } from '@/utils'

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
}

export function ReviewPanel(props: Props) {
  const { review, progress, plies, onStart, onCancel } = props
  const { settings, update } = useSettings()

  if (progress !== null) {
    return (
      <div className="space-y-3 p-4" role="status">
        <p className="font-semibold">Reviewing {plies} moves</p>
        <ProgressBar value={progress} label="Review progress" />
        <div className="flex items-center justify-between">
          <span className="font-mono text-sm text-muted">{Math.round(progress * 100)}%</span>
          <Button size="sm" icon={X} onClick={onCancel}>
            Cancel
          </Button>
        </div>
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
      <div className="space-y-4 p-4">
        <div>
          <p className="font-semibold">{plies ? 'Review this game' : 'Nothing to review yet'}</p>
          <p className="mt-1 text-sm text-muted">
            {plies
              ? 'Stockfish checks every move, then you get accuracy, turning points and better alternatives.'
              : 'Open a game or play some moves on the board first.'}
          </p>
        </div>
        {plies > 0 && preset}
        <Button variant="primary" icon={ScanSearch} disabled={!plies} onClick={onStart} className="w-full">
          Start review
        </Button>
      </div>
    )
  }
  return <ReviewResult {...props} review={review} preset={preset} />
}

function ReviewResult({ review, white, black, onStart, onSelect, currentPly, preset }: Props & { review: StoredReview; preset: React.ReactNode }) {
  const counts = useMemo(() => {
    const out = Object.fromEntries(CLASS_ORDER.map((kind) => [kind, { w: 0, b: 0 }])) as Record<MoveClass, Record<Side, number>>
    for (const move of review.moves) out[move.classification][move.side] += 1
    return out
  }, [review])
  const moments = review.critical.map((ply) => review.moves[ply - 1]).filter((move): move is ReviewedMove => Boolean(move))
  const missed = review.moves.filter((move) => (move.missedOpportunity || move.missedMateIn !== null) && !review.critical.includes(move.ply))

  return (
    <div className="scroll-thin min-h-0 flex-1 space-y-5 overflow-y-auto p-4" data-testid="review-result">
      <div className="grid grid-cols-2 gap-3">
        <Accuracy name={white} side="White" value={review.whiteAccuracy} />
        <Accuracy name={black} side="Black" value={review.blackAccuracy} />
      </div>

      <table className="w-full text-sm">
        <caption className="sr-only">Number of moves in each class</caption>
        <thead>
          <tr className="text-[0.75rem] text-muted">
            <th className="w-12 pb-1 text-right font-medium">White</th>
            <th className="pb-1 font-medium">
              <span className="sr-only">Class</span>
            </th>
            <th className="w-12 pb-1 text-left font-medium">Black</th>
          </tr>
        </thead>
        <tbody>
          {CLASS_ORDER.map((kind) => (
            <tr key={kind} title={CLASS_INFO[kind].meaning}>
              <td className={cx('py-0.5 text-right font-mono', !counts[kind].w && 'text-faint')}>{counts[kind].w}</td>
              <th scope="row" className="py-0.5 font-normal">
                <span className="flex items-center justify-center gap-2">
                  <span aria-hidden className="w-5 text-right font-bold" style={{ color: CLASS_INFO[kind].color }}>
                    {CLASS_INFO[kind].glyph}
                  </span>
                  <span className="w-20 text-left">{CLASS_INFO[kind].label}</span>
                </span>
              </th>
              <td className={cx('py-0.5 text-left font-mono', !counts[kind].b && 'text-faint')}>{counts[kind].b}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <MomentList title="Critical moments" empty="No single move changed the course of this game." moves={moments} onSelect={onSelect} currentPly={currentPly} />
      {missed.length > 0 && <MomentList title="Missed opportunities" moves={missed.slice(0, 8)} onSelect={onSelect} currentPly={currentPly} />}

      <details className="rounded-md border border-line p-3 text-sm">
        <summary className="flex items-center gap-2 font-medium">
          <Info size={15} aria-hidden className="text-muted" />
          How these numbers work
        </summary>
        <div className="mt-2 space-y-2 text-muted">
          <p>
            Every position was searched to depth {review.depth} by {review.engine}. Evaluations become an expected score between 0 and 100 percent, and each move is judged by how
            much of it was given away.
          </p>
          <p>Classes and accuracy are FoundyChess estimates. They are not comparable with scores from other websites, and a deeper search can change them.</p>
        </div>
      </details>

      <details className="rounded-md border border-line p-3 text-sm">
        <summary className="flex items-center gap-2 font-medium">
          <RotateCcw size={15} aria-hidden className="text-muted" />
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
    <div className="rounded-md border border-line bg-raised px-3 py-2.5">
      <p className="truncate text-[0.8125rem] text-muted" title={name}>
        {name}
      </p>
      <p className="display mt-0.5 text-2xl" aria-label={`${side} accuracy ${value ?? 'not available'}`}>
        {value === null ? '–' : value.toFixed(1)}
      </p>
      <p className="text-[0.75rem] text-faint">{side} accuracy</p>
    </div>
  )
}

function MomentList({ title, moves, empty, onSelect, currentPly }: { title: string; moves: readonly ReviewedMove[]; empty?: string; onSelect: (ply: number) => void; currentPly: number }) {
  return (
    <div>
      <h3 className="mb-1.5 text-sm font-semibold">{title}</h3>
      {!moves.length && <p className="text-sm text-muted">{empty}</p>}
      <ul className="-mx-1.5">
        {moves.map((move) => {
          const info = CLASS_INFO[move.classification]
          const number = move.fenBefore.split(' ')[5]
          return (
            <li key={move.ply}>
              <button
                type="button"
                aria-current={move.ply === currentPly}
                onClick={() => onSelect(move.ply)}
                className="flex w-full items-center gap-2.5 rounded-md px-1.5 py-1.5 text-left text-sm hover:bg-raised aria-[current=true]:bg-raised"
              >
                <span className="w-6 text-center font-bold" style={{ color: info.color }} aria-hidden>
                  {info.glyph}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="font-mono font-semibold">
                    {number}
                    {move.side === 'w' ? '.' : '…'} {move.san}
                  </span>
                  <span className="block truncate text-[0.8125rem] text-muted">
                    {info.label}
                    {move.missedMateIn ? `, missed mate in ${move.missedMateIn}` : isSerious(move.classification) && move.bestSan ? `, better was ${move.bestSan}` : ''}
                  </span>
                </span>
                <ChevronRight size={15} aria-hidden className="text-faint" />
              </button>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
