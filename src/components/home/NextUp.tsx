import { ArrowRight } from 'lucide-react'
import { Link } from 'react-router'
import { Card } from '@/components/ui'
import type { Step } from './types'

/** Recommended practice. Everything here comes from what is waiting in your data. */
export function NextUp({ steps, title }: { steps: Step[]; title: string }) {
  return (
    <Card title={title}>
      <ul>
        {steps.map((step) => (
          <li key={step.id} className="border-b border-line last:border-0">
            <Link to={step.to} className="group flex min-h-12 items-center gap-3 rounded-md py-2 hover:bg-raised sm:px-2">
              <step.icon size={18} aria-hidden className="shrink-0 text-muted group-hover:text-accent-text" />
              <span className="min-w-0 flex-1">
                <span className="block text-sm leading-snug font-medium">{step.title}</span>
                <span className="block text-[0.8125rem] leading-snug text-muted">
                  {step.note}
                  {step.minutes ? ` · about ${step.minutes} min` : ''}
                </span>
              </span>
              <ArrowRight size={16} aria-hidden className="shrink-0 text-muted" />
            </Link>
          </li>
        ))}
      </ul>
    </Card>
  )
}
