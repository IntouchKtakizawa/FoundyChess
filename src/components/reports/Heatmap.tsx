import type { ActivityDay } from '@/features/stats/reports'
import { cx, formatDate, plural } from '@/utils'

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const LEVELS = [0, 25, 45, 70, 100]

/** Games per day, one column per week, Monday at the top. The count is also in each cell's title and in the summary. */
export function Heatmap({ weeks, period = `in the last ${weeks.length} weeks` }: { weeks: ActivityDay[][]; period?: string }) {
  const days = weeks.flat()
  const max = Math.max(4, ...days.map((day) => day.games))
  const total = days.reduce((sum, day) => sum + day.games, 0)
  const active = days.filter((day) => day.games > 0).length
  const busiest = days.reduce((best, day) => (day.games > best.games ? day : best), days[0]!)
  const level = (games: number) => (games === 0 ? 0 : Math.min(4, Math.max(1, Math.ceil((games / max) * 4))))
  const monthAt = weeks.map((week, index) => {
    const month = new Date(week[0]!.date).getMonth()
    return index === 0 || month !== new Date(weeks[index - 1]![0]!.date).getMonth() ? MONTHS[month]! : ''
  })
  return (
    <div>
      <div role="img" aria-label={`${plural(total, 'game')} on ${plural(active, 'day')} ${period}`} className="flex gap-2">
        <div aria-hidden className="grid grid-rows-[1rem_repeat(7,1fr)] gap-1 text-[0.6875rem] text-faint">
          <span />
          {['Mon', '', 'Wed', '', 'Fri', '', 'Sun'].map((day, i) => (
            <span key={i} className="flex items-center leading-none">
              {day}
            </span>
          ))}
        </div>
        <div className="grid min-w-0 flex-1 gap-1" style={{ gridTemplateColumns: `repeat(${weeks.length}, minmax(0, 1fr))` }}>
          {weeks.map((week, w) => (
            <div key={week[0]!.key} className="grid min-w-0 grid-cols-1 grid-rows-[1rem_repeat(7,1fr)] gap-1">
              <span className="overflow-visible text-[0.6875rem] leading-4 whitespace-nowrap text-faint">{monthAt[w]}</span>
              {week.map((day) => {
                const l = level(day.games)
                return (
                  <span
                    key={day.key}
                    title={`${formatDate(day.date)}: ${plural(day.games, 'game')}`}
                    className={cx('aspect-square w-full self-center rounded-[3px]', l === 0 && 'bg-well')}
                    style={l ? { background: `color-mix(in oklab, var(--accent) ${LEVELS[l]}%, var(--well))` } : undefined}
                  />
                )
              })}
            </div>
          ))}
        </div>
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-[0.8125rem] text-muted">
        <p>
          {total
            ? `${plural(active, 'active day')}. Busiest: ${formatDate(busiest.date)}, ${plural(busiest.games, 'game')}.`
            : `No games ${period}`}
        </p>
        <p aria-hidden className="flex items-center gap-1.5 text-[0.75rem] text-faint">
          Fewer
          {LEVELS.map((pct, i) => (
            <span key={i} className="size-3 rounded-[3px] bg-well" style={pct ? { background: `color-mix(in oklab, var(--accent) ${pct}%, var(--well))` } : undefined} />
          ))}
          More
        </p>
      </div>
    </div>
  )
}
