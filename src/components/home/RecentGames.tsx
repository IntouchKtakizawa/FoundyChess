import { Link } from 'react-router'
import { moveLabel } from '@/features/analysis/commentary'
import { DISPLAY_INFO } from '@/features/analysis/display'
import { formatTimeControl, SOURCE_LABELS, userResult } from '@/features/chess/library'
import { opponentOf } from '@/features/games/view'
import { userAccuracy } from '@/features/stats/aggregate'
import type { StoredGame, StoredReview } from '@/types'
import { cx, formatDate } from '@/utils'
import { keyMistake } from './form'

const RESULT = { win: { text: 'Won', style: 'text-pos' }, draw: { text: 'Draw', style: 'text-muted' }, loss: { text: 'Lost', style: 'text-neg' } } as const

const ROW = 'grid grid-cols-[2.5rem_minmax(0,1fr)_auto] items-baseline gap-x-3 px-4 py-1.5 md:grid-cols-[2.5rem_minmax(0,1fr)_minmax(0,1.3fr)_minmax(0,1.2fr)_3.5rem]'

/** The newest games as dense rows: result, opponent, opening, accuracy and the move that cost most. */
export function RecentGames({ games, reviews }: { games: readonly StoredGame[]; reviews: Map<string, StoredReview> }) {
  return (
    <>
      <div aria-hidden className={cx(ROW, 'border-t border-line text-[0.75rem] text-muted max-md:hidden')}>
        <span>Result</span>
        <span>Opponent</span>
        <span>Played</span>
        <span>Costliest move, expected score lost</span>
        <span className="text-right">Accuracy</span>
      </div>
      <ul data-testid="recent-games" className="divide-y divide-line border-t border-line">
        {games.map((game) => {
          const review = reviews.get(game.id)
          const result = userResult(game)
          const opponent = opponentOf(game)
          const accuracy = userAccuracy(game, review)
          const key = keyMistake(game, review)
          return (
            <li key={game.id}>
              <Link
                to={`/analysis?game=${encodeURIComponent(game.id)}`}
                className={cx(ROW, 'text-[0.8125rem] hover:bg-raised pointer-coarse:min-h-[44px] pointer-coarse:py-2.5')}
              >
                <span className={cx('font-semibold', result ? RESULT[result].style : 'text-muted')}>{result ? RESULT[result].text : game.result === '*' ? 'Open' : game.result.replace('1/2-1/2', '½–½').replace('-', '–')}</span>
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium">
                    {opponent ? (
                      <>
                        <span className="font-normal text-muted">{game.userSide === 'w' ? 'White vs ' : 'Black vs '}</span>
                        {opponent.name} {opponent.rating && <span className="font-normal text-muted">{opponent.rating}</span>}
                  
    </>
                  ) : (
                    `${game.white} vs ${game.black}`
                  )}
                </span>
              </span>
              <span className="min-w-0 truncate text-muted max-md:col-start-2 max-md:row-start-2">
                <span className="tabular-nums">{formatDate(game.playedAt)}</span>, {SOURCE_LABELS[game.source]} {formatTimeControl(game.timeControl)}
                <span className="max-md:hidden">{game.opening && `, ${game.opening.name}`}</span>
              </span>
              <span className="min-w-0 truncate max-md:col-start-2 max-md:row-start-3">
                {key ? (
                  <>
                    <span className="font-mono text-[0.75rem]">{moveLabel(key.move.fenBefore, key.move.san)}</span>
                    <span className="text-muted">
                      {' '}
                      {DISPLAY_INFO[key.kind].label.toLowerCase()}, −{Math.round(key.move.loss * 100)}%
                    </span>
                  </>
                ) : (
                  <span className="text-muted">{!review ? 'Not analysed' : game.userSide ? 'No inaccuracy or worse' : 'Your side is not known'}</span>
                )}
              </span>
              <span className="text-right font-semibold tabular-nums max-md:col-start-3 max-md:row-start-1">
                {accuracy === null ? <span className="font-normal text-muted">–</span> : accuracy.toFixed(1)}
                <span className="sr-only">{accuracy === null ? 'No accuracy' : ' accuracy'}</span>
              </span>
            </Link>
          </li>
        )
      })}
    </ul>
    </>
  )
}
