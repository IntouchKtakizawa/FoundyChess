import { describeScore, expectedWhite, formatScore } from '@/features/engine/score'
import type { Score, Side } from '@/types'
import { cx } from '@/utils'

/** Shows expected score, not raw centipawns, so the bar does not slam to one end at +3. */
export function EvalBar({ score, orientation, vertical = true, className }: { score: Score | null; orientation: Side; vertical?: boolean; className?: string }) {
  const white = score ? expectedWhite(score) * 100 : 50
  const whiteFirst = orientation === 'b'
  const label = score ? formatScore(score) : '–'
  const whiteAhead = white >= 50
  // The number sits at the end that belongs to the side that is ahead.
  const atStart = whiteAhead === whiteFirst
  return (
    <div
      role="img"
      aria-label={score ? `Evaluation ${label}. ${describeScore(score)}.` : 'No evaluation yet'}
      data-testid="eval-bar"
      className={cx('relative flex overflow-hidden rounded-[4px] border border-line-strong', vertical ? 'w-7 flex-col' : 'h-6 w-full', className)}
      style={{ background: 'var(--eval-black)' }}
    >
      {!whiteFirst && <div className="flex-1" />}
      <div
        className="transition-[height,width] duration-300 ease-out"
        style={{ background: 'var(--eval-white)', ...(vertical ? { height: `${white}%` } : { width: `${white}%` }) }}
      />
      <span
        className={cx(
          'absolute font-mono text-[0.6875rem] font-bold',
          vertical ? 'inset-x-0 text-center' : 'inset-y-0 flex items-center px-1.5',
          vertical ? (atStart ? 'top-1' : 'bottom-1') : atStart ? 'left-0' : 'right-0',
        )}
        style={{ color: whiteAhead ? '#16191f' : '#f8fafc' }}
      >
        {label}
      </span>
    </div>
  )
}
