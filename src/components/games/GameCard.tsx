import { ArrowRight, Dumbbell } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { Avatar } from '@/components/ui/Avatar'
import { isError } from '@/features/analysis/method'
import { heat } from '@/components/analysis/GameTrace'
import { formatTimeControl, SOURCE_LABELS, userResult } from '@/features/chess/library'
import { moveCount, opponentOf } from '@/features/games/view'
import type { StoredGame, StoredReview } from '@/types'
import { cx, plural } from '@/utils'

const RESULT = {
  win: { word: 'Won', bar: 'bg-pos', text: 'text-pos' },
  draw: { word: 'Drawn', bar: 'bg-line-strong', text: 'text-muted' },
  loss: { word: 'Lost', bar: 'bg-neg', text: 'text-neg' },
} as const

const accuracyOf = (game: StoredGame, review?: StoredReview): number | null =>
  review && game.userSide ? (game.userSide === 'w' ? review.whiteAccuracy : review.blackAccuracy) : null

/**
 * One game as a card. The whole card is the link, so the delete button sits outside it.
 * `detailed` adds the second line and the heat strip; the compact form is a single row.
 */
export function GameCard({ game, review, detailed = true, actions }: { game: StoredGame; review?: StoredReview; detailed?: boolean; actions?: ReactNode }) {
  const result = userResult(game)
  const style = result ? RESULT[result] : null
  const opponent = opponentOf(game)
  const accuracy = accuracyOf(game, review)
  const unfinished = game.result === '*'
  const mistakes = review && game.userSide ? review.moves.filter((move) => move.side === game.userSide && isError(move.classification)).length : 0
  const title = opponent ? opponent.name : `${game.white} vs ${game.black}`
  const meta = [
    formatTimeControl(game.timeControl),
    plural(moveCount(game), 'move'),
    SOURCE_LABELS[game.source],
    game.opening?.name,
  ].filter(Boolean)
  return (
    <li className="group relative flex items-stretch overflow-hidden rounded-xl border bg-surface transition-[border-color,background-color,transform] duration-150 hover:-translate-y-px hover:border-line-strong hover:bg-raised">
      <span aria-hidden className={cx('w-2 shrink-0', style?.bar ?? 'bg-line')} />
      <Link
        to={`/analysis?game=${encodeURIComponent(game.id)}`}
        className={cx('grid min-w-0 flex-1 items-center gap-x-3 gap-y-1 px-3 after:absolute after:inset-0', detailed ? 'grid-cols-[minmax(0,1fr)_auto] py-3' : 'grid-cols-[minmax(0,1fr)_auto] py-2')}
      >
        <span className="min-w-0">
          <span className="flex min-w-0 items-center gap-2">
            {opponent && <Avatar name={opponent.name} size={detailed ? 30 : 24} />}
            {game.userSide && (
              <span
                role="img"
                aria-label={game.userSide === 'w' ? 'You played White' : 'You played Black'}
                title={game.userSide === 'w' ? 'You played White' : 'You played Black'}
                className={cx('size-3 shrink-0 rounded-full border', game.userSide === 'w' ? 'border-line-strong bg-white' : 'border-line-strong bg-black')}
              />
            )}
            <span className="truncate text-sm font-semibold">{title}</span>
            {opponent?.rating && <span className="font-mono text-[0.8125rem] text-faint">{opponent.rating}</span>}
          </span>
          <span className={cx('mt-0.5 block truncate text-[0.8125rem] text-muted', !detailed && 'hidden sm:block')}>{meta.join(' · ')}</span>
          {detailed && mistakes > 0 && (
            <span className="relative z-10 mt-1.5 inline-flex">
              <Link to="/training?section=mistakes" className="inline-flex items-center gap-1 rounded-md bg-accent-soft px-1.5 py-0.5 text-[0.75rem] font-medium text-accent-text hover:bg-accent/25">
                <Dumbbell size={12} aria-hidden />
                {plural(mistakes, 'mistake')} to train
              </Link>
            </span>
          )}
        </span>
        <span className="flex items-center gap-3 sm:gap-4">
          {detailed && review && (
            <span aria-hidden className="hidden h-4 w-24 gap-px overflow-hidden rounded-sm lg:flex" title="Heat strip: where expected score was lost">
              {review.moves.map((move) => (
                <span key={move.ply} className="flex-1" style={{ background: heat(move.loss) }} />
              ))}
            </span>
          )}
          <span className="hidden w-20 text-right text-[0.8125rem] sm:block">
            {accuracy !== null ? (
              <>
                <span className="font-mono font-semibold">{accuracy.toFixed(1)}</span>
                <span className="text-muted"> acc.</span>
              </>
            ) : (
              <span className={review ? 'text-muted' : 'text-faint'}>{review ? 'Reviewed' : 'Not analysed'}</span>
            )}
          </span>
          <span className={cx('w-14 text-right text-sm font-semibold', style?.text ?? 'font-mono text-muted')}>
            {style ? style.word : unfinished ? 'Open' : game.result === '1/2-1/2' ? '½–½' : game.result.replace('-', '–')}
          </span>
          <span className="tactile hidden items-center gap-1 rounded-lg border border-line-strong bg-raised px-3 py-1.5 text-[0.8125rem] font-semibold group-hover:cta group-hover:border-transparent md:inline-flex">
            {review ? 'Review' : 'Analyse'}
            <ArrowRight size={14} aria-hidden />
          </span>
        </span>
      </Link>
      {actions && <div className="relative z-10 flex items-center pr-1.5">{actions}</div>}
    </li>
  )
}

export function DayHeading({ children, count, wins = 0, draws = 0, losses = 0 }: { children: ReactNode; count: number; wins?: number; draws?: number; losses?: number }) {
  const finished = wins + draws + losses
  return (
    <h3 className="mb-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[0.8125rem] font-semibold text-muted">
      <span className="text-text">{children}</span>
      <span className="font-normal text-faint">{plural(count, 'game')}</span>
      {finished > 0 && (
        <span className="ml-auto flex items-center gap-2 font-mono text-[0.75rem]" title="Your results that day">
          <span className="text-pos">{wins}W</span>
          <span>{draws}D</span>
          <span className="text-neg">{losses}L</span>
          <span className="text-text">{Math.round(((wins + draws / 2) / finished) * 100)}%</span>
        </span>
      )}
    </h3>
  )
}
