import { Link } from 'react-router'
import { formatTimeControl, SOURCE_LABELS, userResult } from '@/features/chess/library'
import type { StoredGame, StoredReview } from '@/types'
import { cx, formatDate } from '@/utils'
import { heat } from './analysis/GameTrace'

const RESULT_STYLE = { win: 'text-best', draw: 'text-muted', loss: 'text-blunder' } as const
const RESULT_TEXT = { win: 'Won', draw: 'Draw', loss: 'Lost' } as const

export function GameRow({ game, review, children }: { game: StoredGame; review?: StoredReview; children?: React.ReactNode }) {
  const result = userResult(game)
  const accuracy = review && game.userSide ? (game.userSide === 'w' ? review.whiteAccuracy : review.blackAccuracy) : null
  return (
    <li className="flex items-center gap-2 border-b border-line last:border-0">
      <Link to={`/analysis?game=${encodeURIComponent(game.id)}`} className="grid min-w-0 flex-1 grid-cols-[3.2rem_minmax(0,1fr)_auto] items-center gap-3 px-3 py-2.5 hover:bg-raised">
        <span className={cx('text-sm font-semibold', result ? RESULT_STYLE[result] : 'font-mono text-muted')}>
          {result ? RESULT_TEXT[result] : game.result === '1/2-1/2' ? '½–½' : game.result === '*' ? 'Open' : game.result.replace('-', '–')}
        </span>
        <span className="min-w-0">
          <span className="block truncate text-sm font-medium">
            {game.white}
            {game.whiteRating && <span className="font-normal text-faint"> {game.whiteRating}</span>}
            <span className="text-faint"> vs </span>
            {game.black}
            {game.blackRating && <span className="font-normal text-faint"> {game.blackRating}</span>}
          </span>
          <span className="block truncate text-[0.8125rem] text-muted">
            {formatDate(game.playedAt)}, {SOURCE_LABELS[game.source]}, {formatTimeControl(game.timeControl)}
            {game.opening && `, ${game.opening.name}`}
          </span>
        </span>
        <span className="flex items-center gap-3">
          {review && (
            <span aria-hidden className="hidden h-4 w-28 gap-px overflow-hidden rounded-sm md:flex" title="Heat strip: where expected score was lost">
              {review.moves.map((move) => (
                <span key={move.ply} className="flex-1" style={{ background: heat(move.loss) }} />
              ))}
            </span>
          )}
          <span className="w-24 text-right text-[0.8125rem] whitespace-nowrap">
            {accuracy !== null ? (
              <>
                <span className="font-mono font-semibold">{accuracy.toFixed(1)}</span>
                <span className="text-muted"> accuracy</span>
              </>
            ) : (
              <span className="text-muted">{review ? 'Reviewed' : 'Not reviewed'}</span>
            )}
          </span>
        </span>
      </Link>
      {children}
    </li>
  )
}
