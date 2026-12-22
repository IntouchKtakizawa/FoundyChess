import { Lightbulb, TrendingDown, TrendingUp } from 'lucide-react'
import { cx } from '@/utils'
import type { Insight } from './model'

const ICONS = { pos: TrendingUp, neg: TrendingDown, neutral: Lightbulb } as const

/** Plain-language readings of the numbers on the page. Nothing here is a number the page does not already show. */
export function Insights({ items }: { items: Insight[] }) {
  return (
    <section aria-label="What the numbers say" className="panel p-4 sm:p-5">
      <h2 className="display text-[1.0625rem]">What the numbers say</h2>
      {!items.length && <p className="mt-2 text-sm text-muted">Nothing yet. A statement appears once enough games or puzzles stand behind it.</p>}
      <ul className="mt-1">
        {items.map((item) => {
          const Icon = ICONS[item.tone]
          return (
            <li key={item.id} className="flex gap-3 border-b border-line py-2.5 last:border-0">
              <Icon size={16} aria-hidden className={cx('mt-0.5 shrink-0', item.tone === 'pos' ? 'text-pos' : item.tone === 'neg' ? 'text-neg' : 'text-muted')} />
              <div className="min-w-0 text-sm">
                <p className="leading-snug font-semibold">{item.title}</p>
                <p className="mt-0.5 text-[0.8125rem] leading-snug text-muted">{item.body}</p>
              </div>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
