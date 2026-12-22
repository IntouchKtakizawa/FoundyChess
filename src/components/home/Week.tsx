import { Check } from 'lucide-react'
import { Link } from 'react-router'
import { Card } from '@/components/ui'
import { cx, dayKey, plural } from '@/utils'
import { DAY } from './practice'

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

export interface TrainingLine {
  label: string
  value: string
  to: string
}

/** Monday to Sunday of this week, then where each kind of training stands. All of it happened here. */
export function Week({ practice, lines }: { practice: Map<string, number>; lines: TrainingLine[] }) {
  const today = new Date()
  today.setHours(12, 0, 0, 0)
  const monday = today.getTime() - ((today.getDay() + 6) % 7) * DAY
  const days = WEEKDAYS.map((label, index) => {
    const key = dayKey(monday + index * DAY)
    return { label, key, done: practice.get(key) ?? 0, today: key === dayKey() }
  })
  const active = days.filter((day) => day.done).length
  return (
    <Card title="Training" action={<span className="text-[0.8125rem] text-muted">{active} of 7 days this week</span>}>
      <ol className="grid grid-cols-7 gap-1" aria-label="Practice days this week">
        {days.map((day) => (
          <li
            key={day.key}
            aria-current={day.today ? 'date' : undefined}
            className={cx('flex flex-col items-center gap-1 rounded-md border py-1.5 text-[0.6875rem]', day.today ? 'border-accent' : 'border-line')}
          >
            <span className="text-muted">{day.label}</span>
            <span className={cx('flex size-5 items-center justify-center rounded-full', day.done ? 'bg-accent text-on-accent' : 'bg-well text-muted')}>
              {day.done ? <Check size={12} strokeWidth={3} aria-label={plural(day.done, 'session')} /> : <span aria-hidden>·</span>}
            </span>
          </li>
        ))}
      </ol>
      <ul className="mt-2">
        {lines.map((line) => (
          <li key={line.label} className="border-b border-line last:border-0">
            <Link to={line.to} className="flex items-baseline justify-between gap-3 rounded-md py-1.5 text-sm hover:bg-raised sm:px-2">
              <span>{line.label}</span>
              <span className="text-right text-muted tabular-nums">{line.value}</span>
            </Link>
          </li>
        ))}
      </ul>
    </Card>
  )
}
