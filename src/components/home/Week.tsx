import { Check } from 'lucide-react'
import { cx, dayKey, plural } from '@/utils'
import { DAY } from './practice'

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

/** Monday to Sunday of this week, in one row. All of it happened here. */
export function Week({ practice, title, note }: { practice: Map<string, number>; title: string; note?: string }) {
  const today = new Date()
  today.setHours(12, 0, 0, 0)
  const monday = today.getTime() - ((today.getDay() + 6) % 7) * DAY
  const days = WEEKDAYS.map((label, index) => {
    const key = dayKey(monday + index * DAY)
    return { label, key, done: practice.get(key) ?? 0, today: key === dayKey() }
  })
  const active = days.filter((day) => day.done).length
  return (
    <section aria-label={title} className="panel px-4 py-3">
      <p className="flex flex-wrap items-baseline justify-between gap-x-3 text-[0.8125rem] text-muted">
        <span className="text-sm font-semibold text-text">{title}</span>
        <span>
          {active} of 7 days this week{note && `, ${note}`}
        </span>
      </p>
      <ol className="mt-2 grid grid-cols-7 gap-1" aria-label="Practice days this week">
        {days.map((day) => (
          <li key={day.key} aria-current={day.today ? 'date' : undefined} className={cx('flex items-center justify-center gap-1 rounded-md border py-1 text-[0.6875rem]', day.today ? 'border-accent' : 'border-line', day.done ? 'font-semibold' : 'text-muted')}>
            {day.label}
            {day.done > 0 && <Check size={11} strokeWidth={3} role="img" aria-label={plural(day.done, 'exercise')} className="text-accent-text" />}
          </li>
        ))}
      </ol>
    </section>
  )
}
