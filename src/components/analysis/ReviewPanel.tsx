import { ChevronRight, Crosshair, Info, ListChecks, RotateCcw, ScanSearch, Target, X } from 'lucide-react'
import { useMemo } from 'react'
import { Button, IconTile, ProgressBar, Ring, Segmented, type Hue } from '@/components/ui'
import { useSettings } from '@/contexts/SettingsContext'
import { DISPLAY_INFO, DISPLAY_ORDER, displayKind, type DisplayKind } from '@/features/analysis/display'
import { isSerious } from '@/features/analysis/method'
import { REVIEW_PRESETS } from '@/features/analysis/review'
import type { ReviewDepth, ReviewedMove, Side, StoredReview } from '@/types'
import { cx } from '@/utils'
import { ClassIcon } from './ClassIcon'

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
  /** The interactive game trace, shown under the accuracy figures. */
  trace?: React.ReactNode
}

export function ReviewPanel(props: Props) {
  const { review, progress, plies, onStart, onCancel } = props
  const { settings, update } = useSettings()

  if (progress !== null) {
    return (
      <div className="scroll-thin min-h-0 overflow-y-auto p-5 text-center flex flex-col items-center gap-4 [&>*]:shrink-0" role="status">
        <Ring value={progress} size={104} stroke={10} label="Review progress">
          <span className="text-xl">{Math.round(progress * 100)}%</span>
        </Ring>
        <div>
          <p className="display text-lg">Reviewing {plies} moves</p>
          <p className="mt-1 text-sm text-muted">
            Stockfish is checking move {Math.min(plies, Math.max(1, Math.round(progress * plies)))} of {plies}. You can keep this page open and look around.
          </p>
        </div>
        <div className="w-full">
          <ProgressBar value={progress} label="Review progress" />
        </div>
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
        <div className="flex items-center gap-3">
          <IconTile icon={ScanSearch} hue="report" size="lg" solid />
          <div>
            <p className="display text-lg">{plies ? 'Review this game' : 'Nothing to review yet'}</p>
            <p className="text-sm text-muted">{plies ? `${plies} moves on the board` : 'Open a game or play some moves first.'}</p>
          </div>
        </div>
        <ul className="grid gap-2 text-sm">
          <Benefit icon={ListChecks} hue="analysis" text="Every move graded, from Brilliant to Blunder" />
          <Benefit icon={Target} hue="report" text="An accuracy score for each side" />
          <Benefit icon={Crosshair} hue="play" text="Turning points, with the better move shown" />
        </ul>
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

function ReviewResult({ review, white, black, onStart, onSelect, currentPly, preset, trace }: Props & { review: StoredReview; preset: React.ReactNode }) {
  const counts = useMemo(() => {
    const out = Object.fromEntries(DISPLAY_ORDER.map((kind) => [kind, { w: 0, b: 0 }])) as Record<DisplayKind, Record<Side, number>>
    for (const move of review.moves) out[displayKind(move)][move.side] += 1
    return out
  }, [review])
  const shown = DISPLAY_ORDER.filter((kind) => counts[kind].w + counts[kind].b > 0)
  const unused = DISPLAY_ORDER.filter((kind) => counts[kind].w + counts[kind].b === 0)
  const moments = review.critical.map((ply) => review.moves[ply - 1]).filter((move): move is ReviewedMove => Boolean(move))
  const missed = review.moves.filter((move) => (move.missedOpportunity || move.missedMateIn !== null) && !review.critical.includes(move.ply))

  return (
    <div className="scroll-thin min-h-0 flex-1 space-y-5 overflow-y-auto p-4" data-testid="review-result">
      <div className="grid grid-cols-2 gap-2">
        <Accuracy name={white} side="White" value={review.whiteAccuracy} />
        <Accuracy name={black} side="Black" value={review.blackAccuracy} />
      </div>
      {trace}
      <MomentList title="Critical moments" empty="No single move changed the course of this game." moves={moments} onSelect={onSelect} currentPly={currentPly} />
      {missed.length > 0 && <MomentList title="Missed opportunities" moves={missed.slice(0, 8)} onSelect={onSelect} currentPly={currentPly} />}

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
    <div className="flex min-w-0 items-center gap-3 rounded-2xl border border-line bg-[linear-gradient(180deg,var(--raised),transparent)] p-2.5">
      <div aria-hidden>
        <Ring value={(value ?? 0) / 100} size={64} stroke={7} label={`${side} accuracy`}>
          <span className="text-[0.8125rem]">{value === null ? '–' : value.toFixed(1)}</span>
        </Ring>
      </div>
      <div className="min-w-0">
        <p className="truncate text-sm font-semibold" title={name}>
          {name}
        </p>
        <p className="text-[0.75rem] text-muted" aria-label={`${side} accuracy ${value ?? 'not available'}`}>
          {side} accuracy
        </p>
      </div>
    </div>
  )
}

function Benefit({ icon, hue, text }: { icon: typeof ListChecks; hue: Hue; text: string }) {
  return (
    <li className="flex items-center gap-2.5">
      <IconTile icon={icon} hue={hue} size="sm" />
      <span>{text}</span>
    </li>
  )
}

function MomentList({ title, moves, empty, onSelect, currentPly }: { title: string; moves: readonly ReviewedMove[]; empty?: string; onSelect: (ply: number) => void; currentPly: number }) {
  return (
    <div>
      <h3 className="mb-1.5 text-sm font-semibold">{title}</h3>
      {!moves.length && <p className="text-sm text-muted">{empty}</p>}
      <ul className="grid gap-1.5">
        {moves.map((move) => {
          const kind = displayKind(move)
          const number = move.fenBefore.split(' ')[5]
          return (
            <li key={move.ply}>
              <button
                type="button"
                aria-current={move.ply === currentPly}
                onClick={() => onSelect(move.ply)}
                style={{ borderLeftColor: DISPLAY_INFO[kind].color }}
                className="flex w-full items-center gap-2.5 rounded-lg border border-l-[3px] border-line bg-raised/40 px-2.5 py-2 text-left text-sm transition-colors hover:bg-raised aria-[current=true]:border-accent aria-[current=true]:bg-raised"
              >
                <ClassIcon kind={kind} size={20} />
                <span className="min-w-0 flex-1">
                  <span className="font-mono font-semibold">
                    {number}
                    {move.side === 'w' ? '.' : '…'} {move.san}
                  </span>
                  <span className="block truncate text-[0.8125rem] text-muted">
                    {DISPLAY_INFO[kind].label}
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
