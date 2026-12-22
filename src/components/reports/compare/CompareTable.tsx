import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { DISPLAY_INFO, DISPLAY_ORDER } from '@/features/analysis/display'
import { PHASES } from '@/features/analysis/summary'
import { formatTimeControl } from '@/features/chess/library'
import { PHASE_LABELS } from '@/features/stats/aggregate'
import { COMPARE_RULES, type GameFigures, type ReviewFigures } from '@/features/stats/compare'
import { cx, formatDate } from '@/utils'
import { percent } from '../model'
import { formatSeconds } from '../time/scale'
import { resultText } from './GameSelect'

export const COLORS = { a: 'var(--accent-text)', b: 'var(--hue-analysis)' } as const

/** The line style of a game in the chart, repeated above its column. */
export const LineKey = ({ game }: { game: 'a' | 'b' }) => (
  <svg aria-hidden width="22" height="4" className="mr-1.5 inline-block shrink-0 align-middle">
    <line x1="1" x2="21" y1="2" y2="2" stroke={COLORS[game]} strokeWidth="2.5" strokeDasharray={game === 'b' ? '5 4' : undefined} strokeLinecap="round" />
  </svg>
)

const fixed = (value: number | null) => (value === null ? '–' : value.toFixed(1))
const points = (change: number) => `${change > 0 ? '+' : ''}${Math.round(change * 100)} points`
const signed = (value: number) => `${value > 0 ? '+' : ''}${value}`

function GroupRow({ title }: { title: string }) {
  return (
    <tr>
      <th colSpan={3} scope="colgroup" className="pt-4! text-left! font-semibold! text-text!">
        {title}
      </th>
    </tr>
  )
}

export function CompareTable({ a, b }: { a: GameFigures; b: GameFigures }) {
  const row = (label: ReactNode, pick: (figures: GameFigures) => ReactNode) => (
    <tr>
      <th scope="row" className="text-left! text-[0.8125rem]! font-normal!">
        {label}
      </th>
      <td className="whitespace-normal!">{pick(a)}</td>
      <td className="whitespace-normal!">{pick(b)}</td>
    </tr>
  )
  const reviewed = (label: ReactNode, pick: (review: ReviewFigures) => ReactNode) => row(label, ({ review }) => (review ? pick(review) : '–'))
  const timed = (label: string, pick: (time: NonNullable<GameFigures['time']>) => ReactNode) => row(label, ({ time }) => (time ? pick(time) : '–'))
  return (
    <table className="stats-table table-fixed" data-testid="compare-table">
      <colgroup>
        <col className="w-[34%]" />
        <col />
        <col />
      </colgroup>
      <thead>
        <tr>
          <th scope="col">
            <span className="sr-only">Measure</span>
          </th>
          {([['a', a], ['b', b]] as const).map(([key, { game }]) => (
            <th key={key} scope="col" className="whitespace-normal! text-text!">
              <span className="inline-block font-semibold whitespace-nowrap"><LineKey game={key} />Game {key.toUpperCase()}</span>
              <Link to={`/analysis?game=${encodeURIComponent(game.id)}`} className="ml-2 inline-block text-accent-text underline underline-offset-4">
                Open
              </Link>
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {row('Result', (figures) => (
          <span className={cx('font-semibold', figures.result === 'win' && 'text-pos', figures.result === 'loss' && 'text-neg')}>{resultText(figures.game)}</span>
        ))}
        {row('Opponent', (figures) => (
          <span className="break-words">
            {figures.opponent}
            {figures.opponentRating !== null && ` (${figures.opponentRating})`}
          </span>
        ))}
        {row('Opponent rating against yours', ({ ratingGap }) => (ratingGap === null ? '–' : signed(ratingGap)))}
        {row('Your side', ({ side }) => (side === 'w' ? 'White' : 'Black'))}
        {row('Date', ({ game }) => (game.playedAt > 0 ? formatDate(game.playedAt) : '–'))}
        {row('Time control', ({ game }) => formatTimeControl(game.timeControl))}
        {row('Opening', ({ game }) => (game.opening ? <span className="text-[0.8125rem]">{game.opening.name}</span> : '–'))}
        {reviewed('Named theory', ({ theoryPlies }) => `${theoryPlies / 2} moves`)}

        <GroupRow title="Quality of play" />
        {reviewed('Accuracy', ({ accuracy }) => <span className="font-semibold">{fixed(accuracy)}</span>)}
        {PHASES.map((phase) => (
          <tr key={phase}>
            <th scope="row" className="pl-3! text-left! text-[0.8125rem]! font-normal!">
              {PHASE_LABELS[phase]}
            </th>
            {[a, b].map((figures, index) => (
              <td key={index}>{fixed(figures.review?.phases[phase] ?? null)}</td>
            ))}
          </tr>
        ))}
        {reviewed('Consistency', ({ consistency }) => consistency ?? '–')}
        {reviewed('Average centipawn loss', ({ centipawns }) => (centipawns.value === null ? <span title={`Needs ${COMPARE_RULES.minCentipawnMoves} moves with a centipawn value, here ${centipawns.moves}`}>–</span> : Math.round(centipawns.value)))}
        {reviewed('Biggest swing for you', ({ swing }) =>
          swing ? (
            <>
              {points(swing.change)} <span className="block text-[0.75rem] text-muted">at {swing.label}</span>
            </>
          ) : (
            'None of 10 points'
          ),
        )}

        <GroupRow title="Your time" />
        {timed('Total', (time) => formatSeconds(time.used))}
        {timed('Median per move', (time) => formatSeconds(time.median))}
        {timed('Longest think', (time) => `${formatSeconds(time.longest.spent!)} at move ${time.longest.move}`)}
        {timed('Clock left at the end', (time) => percent(time.left))}
      </tbody>
    </table>
  )
}

const CLASSES = DISPLAY_ORDER

export function ClassTable({ a, b }: { a: GameFigures; b: GameFigures }) {
  const most = Math.max(1, ...[a, b].flatMap(({ review }) => Object.values(review?.classes ?? {})))
  return (
    <table className="stats-table table-fixed">
      <thead>
        <tr>
          <th scope="col">Your moves</th>
          <th scope="col">
            <LineKey game="a" /> Game A
          </th>
          <th scope="col">
            <LineKey game="b" /> Game B
          </th>
        </tr>
      </thead>
      <tbody>
        {CLASSES.map((kind) => {
          const { label, glyph, color } = DISPLAY_INFO[kind]
          return (
            <tr key={kind}>
              <th scope="row" className="text-left! text-[0.8125rem]! font-normal! text-text!">
                <span aria-hidden className="mr-1.5 inline-block w-5 text-center font-mono font-bold" style={{ color }}>
                  {glyph}
                </span>
                {label}
              </th>
              {[a, b].map(({ review }, index) => {
                const count = review?.classes[kind] ?? 0
                return (
                  <td key={index}>
                    <span className="flex items-center justify-end gap-2.5">
                      {review && (
                        <span aria-hidden className="flex h-1.5 flex-1 justify-end max-sm:hidden">
                          <span className="block h-full rounded-full" style={{ width: `${(count / most) * 100}%`, background: color }} />
                        </span>
                      )}
                      <span className={cx('min-w-6', !count && 'text-faint')}>{review ? count : '–'}</span>
                    </span>
                  </td>
                )
              })}
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}
