import { Lightbulb, TrendingDown, TrendingUp } from 'lucide-react'
import { IconTile } from '@/components/ui'
import type { Insight } from './model'

/** Plain-language readings of the numbers on the page. Nothing here is a number the page does not already show. */
export function Insights({ items }: { items: Insight[] }) {
  if (!items.length) return null
  return (
    <section aria-label="What the numbers say">
      <h2 className="eyebrow mb-2.5 text-accent-text">What the numbers say</h2>
      <ul className="stagger grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {items.map((item) => (
          <li key={item.id} className="panel flex gap-3 p-4">
            <IconTile icon={item.tone === 'pos' ? TrendingUp : item.tone === 'neg' ? TrendingDown : Lightbulb} hue={item.tone === 'pos' ? 'train' : item.tone === 'neg' ? 'play' : 'analysis'} />
            <div className="min-w-0">
              <p className="text-[0.9375rem] leading-snug font-semibold">{item.title}</p>
              <p className="mt-1 text-[0.8125rem] leading-snug text-muted">{item.body}</p>
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}
