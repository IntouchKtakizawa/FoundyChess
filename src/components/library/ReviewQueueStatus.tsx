import { Link } from 'react-router'
import { queuePosition, timeLeft, useReviewQueue } from '@/contexts/ReviewQueueContext'
import { cx } from '@/utils'

/** One line for the app shell while games are reviewed in the background. Shows nothing otherwise. */
export function ReviewQueueStatus({ compact, className }: { compact?: boolean; className?: string }) {
  const review = useReviewQueue()
  if (!review || (review.state.status !== 'running' && review.state.status !== 'paused')) return null
  const { state } = review
  const paused = state.status === 'paused'
  const position = queuePosition(state)
  const left = paused ? 'paused' : timeLeft(state)
  const label = `Game reviews: ${position}${left ? `, ${left}` : ''}. Open the library.`
  return (
    <Link
      to="/library"
      aria-label={label}
      title={compact ? label : undefined}
      className={cx('flex min-h-8 items-center gap-2 rounded-md px-2 text-[0.8125rem] text-muted hover:bg-raised hover:text-text pointer-coarse:min-h-11', className)}
    >
      <span aria-hidden className={cx('size-1.5 shrink-0 rounded-full', paused ? 'border border-muted' : 'bg-accent')} />
      <span className="tabular-nums">{compact ? position : `${paused ? 'Reviews paused' : 'Reviewing'} ${position}`}</span>
      {!compact && !paused && left && <span className="ml-auto truncate text-xs">{left}</span>}
    </Link>
  )
}
