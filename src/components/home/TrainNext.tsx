import { ChevronRight } from 'lucide-react'
import { Link } from 'react-router'
import { IconTile } from '@/components/ui'
import type { Step } from './types'

export function TrainNext({ steps, title, eyebrow }: { steps: Step[]; title: string; eyebrow?: string }) {
  return (
    <section className="practice-list">
      {eyebrow && <p className="eyebrow mb-1">{eyebrow}</p>}
      <h2 className="display mb-3 text-xl">{title}</h2>
      <ul className="stagger divide-y border-y">
        {steps.map((step) => (
          <li key={step.id}>
            <Link to={step.to} className="group flex items-center gap-3 py-3 pr-1 transition-colors hover:bg-surface">
              <IconTile icon={step.icon} hue={step.hue} size="md" />
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">{step.title}</span>
                <span className="block text-sm text-muted">{step.note}</span>
              </span>
              {step.minutes && <span className="font-mono text-xs text-muted">~{step.minutes} min</span>}
              <ChevronRight size={16} aria-hidden className="text-faint transition-transform group-hover:translate-x-0.5 group-hover:text-accent-text" />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}
