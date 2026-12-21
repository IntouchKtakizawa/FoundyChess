import { describeScore, expectedWhite, formatScore } from '@/features/engine/score'
import type { Score, Side } from '@/types'
import { clamp, cx } from '@/utils'

interface Props {
  /** The last reliable evaluation. */
  score: Score | null
  /** `score` still belongs to the previous position, and a new one is on its way. */
  pending?: boolean
  orientation: Side
  vertical?: boolean
  className?: string
}

/** Only a forced mate fills the bar. A won position still shows a sliver of the other side. */
function whiteShare(score: Score | null): number {
  if (!score) return 50
  const share = expectedWhite(score) * 100
  return score.kind === 'mate' ? share : clamp(share, 3, 97)
}

/** Shows expected score, not raw centipawns, so the bar does not slam to one end at +3. */
export function EvalBar({ score, pending = false, orientation, vertical = true, className }: Props) {
  const white = whiteShare(score)
  // White's share grows from the bottom of an upright bar and from the left of a lying one.
  const whiteFirst = vertical === (orientation === 'b')
  // While a new evaluation is on its way the last one stays, dimmed, so that nothing flickers.
  const label = score ? formatScore(score) : pending ? '…' : '–'
  const whiteAhead = white >= 50
  // The number sits at the end that belongs to the side that is ahead.
  const atStart = whiteAhead === whiteFirst
  const mate = score?.kind === 'mate'
  const track = vertical ? 'w-9 flex-col' : 'h-7 w-full'
  return (
    <div
      role="img"
      aria-label={score ? `${pending ? 'Previous evaluation' : 'Evaluation'} ${label}. ${describeScore(score)}.` : pending ? 'Analyzing this position' : 'No evaluation yet'}
      data-testid="eval-bar"
      data-pending={pending || undefined}
      className={cx('relative flex shrink-0 overflow-hidden rounded-xl border border-line-strong shadow-[inset_0_2px_6px_rgb(0_0_0/0.45),0_1px_0_rgb(255_255_255/0.05)]', track, className)}
      style={{ background: 'linear-gradient(180deg, color-mix(in srgb, var(--eval-black) 88%, black), var(--eval-black))' }}
    >
      <div
        className={cx('absolute inset-0 transition-transform duration-500 ease-out', vertical ? (whiteFirst ? 'origin-top' : 'origin-bottom') : whiteFirst ? 'origin-left' : 'origin-right')}
        style={{ background: 'linear-gradient(90deg, var(--eval-white), color-mix(in srgb, var(--eval-white) 86%, #b89a78))', transform: `${vertical ? 'scaleY' : 'scaleX'}(${white / 100})` }}
      />
      {[25, 75].map((at) => (
        <span key={at} aria-hidden className={cx('absolute bg-[#8b93a1]/55', vertical ? 'right-0 h-px w-2' : 'bottom-0 h-2 w-px')} style={vertical ? { top: `${at}%` } : { left: `${at}%` }} />
      ))}
      <span aria-hidden className={cx('absolute bg-accent/80', vertical ? 'inset-x-0 top-1/2 h-0.5 -translate-y-1/2' : 'inset-y-0 left-1/2 w-0.5 -translate-x-1/2')} />
      <span
        className={cx(
          'absolute z-10 font-mono text-[0.6875rem] font-bold transition-opacity',
          pending && 'opacity-70',
          vertical ? 'inset-x-0 text-center' : 'inset-y-0 flex items-center px-2',
          vertical ? (atStart ? 'top-1.5' : 'bottom-1.5') : atStart ? 'left-0' : 'right-0',
          mate && 'underline decoration-accent decoration-2 underline-offset-2',
        )}
        style={{ color: whiteAhead ? '#16191f' : '#f8fafc' }}
      >
        {label}
      </span>
      {pending && <span aria-hidden className={cx('absolute bg-accent [animation:pulse-soft_1.1s_ease-in-out_infinite]', vertical ? 'inset-y-0 right-0 w-[3px]' : 'inset-x-0 bottom-0 h-[3px]')} />}
    </div>
  )
}
