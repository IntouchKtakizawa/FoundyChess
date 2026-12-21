import { CalendarDays, Check, Flame, Unplug } from 'lucide-react'
import { Link } from 'react-router'
import { Badge, Card, OutcomeBar, ResultStrip, Ring, Sparkline } from '@/components/ui'
import { SOURCE_LABELS, SPEED_LABELS } from '@/features/chess/library'
import type { PlayerSummary } from '@/features/games/view'
import type { Results } from '@/features/stats/aggregate'
import type { RatingPoint } from '@/features/stats/reports'
import type { Speed } from '@/types'
import { cx, dayKey, plural } from '@/utils'

const DAY = 86_400_000
const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const link = 'text-sm font-medium text-accent-text underline underline-offset-4'

/** The latest rating the sites wrote into your games, with the path it took. */
export function RatingCard({ player, series, speed, accounts }: { player: PlayerSummary; series: RatingPoint[]; speed: Speed | null; accounts: { lichess?: string; chesscom?: string } }) {
  const main = player.ratings.find((item) => item.speed === speed) ?? player.ratings[0]
  const others = player.ratings.filter((item) => item !== main).slice(0, 3)
  return (
    <Card title="Rating" eyebrow={main ? SPEED_LABELS[main.speed] : 'From your games'} action={<Link to="/statistics" className={link}>Reports</Link>} className="flex flex-col">
      {main ? (
        <div data-testid="ratings" className="flex flex-1 flex-col">
          <div className="flex items-end justify-between gap-3">
            <p className="stat-num heat-text text-[3.25rem] leading-none">{main.rating}</p>
            {main.change !== 0 && (
              <Badge tone={main.change > 0 ? 'pos' : 'neg'} className="mb-1.5">
                {main.change > 0 ? '+' : ''}
                {main.change} overall
              </Badge>
            )}
          </div>
          <Sparkline values={series.map((point) => point.rating)} label={`Your ${SPEED_LABELS[main.speed].toLowerCase()} rating over ${plural(series.length, 'game')}`} className="mt-3" height={56} />
          <p className="mt-2 text-[0.8125rem] text-muted">{plural(main.games, 'game')} with a rating, as written by the site.</p>
          {others.length > 0 && (
            <ul className="mt-3 flex flex-wrap gap-1.5">
              {others.map((item) => (
                <li key={item.speed} className="rounded-lg border bg-bg px-2 py-1 text-[0.8125rem]">
                  <span className="text-muted">{SPEED_LABELS[item.speed]}</span> <span className="font-mono font-semibold">{item.rating}</span>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-auto flex flex-wrap items-center gap-x-3 pt-3 text-[0.8125rem] text-muted">
            {accounts.lichess || accounts.chesscom ? (
              <>
                {accounts.lichess && <span>Lichess: <span className="font-medium text-text">{accounts.lichess}</span></span>}
                {accounts.chesscom && <span>Chess.com: <span className="font-medium text-text">{accounts.chesscom}</span></span>}
              </>
            ) : (
              <span className="inline-flex items-center gap-1.5"><Unplug size={14} aria-hidden />{player.name ? `Games under ${player.name}${player.source ? ` (${SOURCE_LABELS[player.source]})` : ''}` : 'No account used yet'}</span>
            )}
          </p>
        </div>
      ) : (
        <div className="flex flex-1 flex-col justify-center gap-2 text-sm text-muted">
          <p className="stat-num text-[3.25rem] leading-none text-faint">–</p>
          <p>Ratings come from games you import from Lichess or Chess.com. Games from a PGN file carry none.</p>
          <Link to="/import" className={link}>Import from a site</Link>
        </div>
      )}
    </Card>
  )
}

/** Score as a ring, the counts, and the run of recent results. */
export function ResultsCard({ overall, strip, accuracy, brilliants, reviewed }: { overall: Results; strip: ('win' | 'draw' | 'loss')[]; accuracy: number | null; brilliants: number; reviewed: boolean }) {
  return (
    <Card title="Results" eyebrow={overall.games ? plural(overall.games, 'finished game') : 'No finished games'} action={<Link to="/library" className={link}>Games</Link>}>
      <section aria-label="Performance" data-testid="performance">
        <div className="flex items-center gap-4">
          <Ring value={overall.score ?? 0} size={104} stroke={10} label="Points scored">
            <span className="text-xl">{overall.score === null ? '–' : `${Math.round(overall.score * 100)}%`}</span>
          </Ring>
          <dl className="grid flex-1 grid-cols-3 gap-2 text-center">
            {([['Won', overall.win, 'text-pos'], ['Drawn', overall.draw, 'text-muted'], ['Lost', overall.loss, 'text-neg']] as const).map(([label, value, tone]) => (
              <div key={label} className="flex flex-col-reverse rounded-xl border bg-bg px-1 py-2">
                <dt className="eyebrow mt-0.5">{label}</dt>
                <dd className={cx('stat-num text-2xl', tone)}>{value}</dd>
              </div>
            ))}
          </dl>
        </div>
        {strip.length > 0 && (
          <div className="mt-4">
            <p className="eyebrow mb-1.5">Last {strip.length}, oldest first</p>
            <ResultStrip results={strip} />
            <OutcomeBar win={overall.win} draw={overall.draw} loss={overall.loss} className="mt-2" />
          </div>
        )}
        <p className="mt-3 text-[0.8125rem] text-muted">
          Points scored, a draw counts half.{' '}
          {reviewed ? (
            <>
              Recent accuracy <span className="font-mono font-semibold text-text">{accuracy === null ? '–' : accuracy.toFixed(1)}</span>
              {brilliants > 0 && <>, {plural(brilliants, 'brilliant move')}</>}.
            </>
          ) : (
            'Review a game to see your accuracy.'
          )}
        </p>
      </section>
    </Card>
  )
}

/** Consecutive days with practice, counted back from today, or from yesterday while today is still open. */
export function practiceStreak(practice: Map<string, number>): number {
  let time = new Date().setHours(12, 0, 0, 0)
  if (!practice.has(dayKey(time))) time -= DAY
  let count = 0
  while (practice.has(dayKey(time))) {
    count += 1
    time -= DAY
  }
  return count
}

/** Monday to Sunday of this week. A day is lit when something was practised that day. */
export function WeekCard({ practice, sessions }: { practice: Map<string, number>; sessions: number }) {
  const today = new Date()
  today.setHours(12, 0, 0, 0)
  const monday = today.getTime() - ((today.getDay() + 6) % 7) * DAY
  const days = WEEKDAYS.map((label, index) => {
    const time = monday + index * DAY
    return { label, key: dayKey(time), done: practice.get(dayKey(time)) ?? 0, today: dayKey(time) === dayKey(), future: time > today.getTime() && dayKey(time) !== dayKey() }
  })
  const active = days.filter((day) => day.done).length
  const streak = practiceStreak(practice)
  return (
    <Card title="This week" eyebrow="Practice" action={<span className="flex items-center gap-1.5 text-[0.8125rem] text-muted"><CalendarDays size={14} aria-hidden />{active} of 7 days</span>} className="md:col-span-2 lg:col-span-1">
      <div className="flex items-center gap-3">
        <span aria-hidden className={cx('flex size-12 shrink-0 items-center justify-center rounded-2xl', streak ? 'bg-accent-soft text-accent-text shadow-[inset_0_0_0_1px_rgb(255_140_50/0.35)]' : 'bg-raised text-faint')}>
          <Flame size={26} />
        </span>
        <div>
          <p className="stat-num text-[2rem] leading-none">{streak}</p>
          <p className="mt-1 text-[0.8125rem] text-muted">{streak ? `day${streak === 1 ? '' : 's'} in a row` : 'No streak yet. Practice today to start one.'}</p>
        </div>
      </div>
      <ol className="mt-4 grid grid-cols-7 gap-1.5" aria-label="Practice days this week">
        {days.map((day) => (
          <li
            key={day.key}
            aria-current={day.today ? 'date' : undefined}
            className={cx('flex flex-col items-center gap-1 rounded-xl border py-2 text-[0.6875rem]', day.today ? 'border-accent bg-raised' : 'border-line', day.future && 'border-dashed')}
          >
            <span className={day.today ? 'font-semibold text-text' : 'text-muted'}>{day.label}</span>
            <span className={cx('flex size-6 items-center justify-center rounded-full', day.done ? 'bg-accent text-on-accent shadow-[0_2px_0_var(--accent-deep)]' : 'bg-well text-faint')}>
              {day.done ? <Check size={14} strokeWidth={3} aria-label={plural(day.done, 'session')} /> : <span aria-hidden>·</span>}
            </span>
          </li>
        ))}
      </ol>
      <p className="mt-3 text-[0.8125rem] text-muted">{plural(sessions, 'training session')} in the last 7 days.</p>
    </Card>
  )
}
