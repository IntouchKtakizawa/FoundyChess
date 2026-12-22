import { Link } from 'react-router'
import { formatTimeControl, SOURCE_LABELS, userResult } from '@/features/chess/library'
import { opponentOf } from '@/features/games/view'
import { userAccuracy } from '@/features/stats/aggregate'
import type { StoredGame, StoredReview } from '@/types'
import { cx, formatDate } from '@/utils'

const RESULT_STYLE = { win: 'text-pos', draw: 'text-muted', loss: 'text-neg' } as const
const RESULT_TEXT = { win: 'Won', draw: 'Draw', loss: 'Lost' } as const

/**
 * One game as a compact row that opens it in Analysis. When your side is known the row is titled by
 * the opponent. With `analysed`, the second line says when the game was analysed and how deeply,
 * not when it was played.
 */
export function GameRow({ game, review, analysed }: { game: StoredGame; review?: StoredReview; analysed?: boolean }) {
  const result = userResult(game)
  const accuracy = userAccuracy(game, review)
  const opponent = opponentOf(game)
  const side = game.userSide === 'w' ? 'as White' : game.userSide === 'b' ? 'as Black' : null
  const meta =
    analysed && review
      ? [SOURCE_LABELS[game.source], `analysed ${formatDate(review.updatedAt)}`, `depth ${review.depth}`, side]
      : [SOURCE_LABELS[game.source], formatDate(game.playedAt), side, formatTimeControl(game.timeControl), game.opening?.name]
  return (
    <li className="border-b border-line last:border-0">
      <Link to={`/analysis?game=${encodeURIComponent(game.id)}`} className="grid min-w-0 grid-cols-[2.75rem_minmax(0,1fr)_auto] items-center gap-2 rounded-md py-2 hover:bg-raised sm:gap-3 sm:px-2">
        <span className={cx('text-[0.8125rem] font-semibold', result ? RESULT_STYLE[result] : 'font-mono text-muted')}>
          {result ? RESULT_TEXT[result] : game.result === '1/2-1/2' ? '½–½' : game.result === '*' ? 'Open' : game.result.replace('-', '–')}
        </span>
        <span className="min-w-0">
          <span className="block truncate text-sm font-medium">
            <span className="font-normal text-muted">{opponent ? 'vs ' : ''}</span>
            {opponent ? opponent.name : `${game.white} vs ${game.black}`}
            {opponent?.rating && <span className="font-normal text-muted"> {opponent.rating}</span>}
          </span>
          <span className={cx('block text-[0.8125rem] text-muted', !analysed && 'truncate')}>{meta.filter(Boolean).join(' · ')}</span>
        </span>
        <span className="text-right text-[0.8125rem] whitespace-nowrap">
          {accuracy !== null ? (
            <>
              <span className="font-mono font-semibold">{accuracy.toFixed(1)}</span>
              <span className="text-muted">
                <span aria-hidden> acc.</span>
                <span className="sr-only"> accuracy</span>
              </span>
            </>
          ) : (
            <span className="text-muted">{review ? 'Reviewed' : 'Not analysed'}</span>
          )}
        </span>
      </Link>
    </li>
  )
}
