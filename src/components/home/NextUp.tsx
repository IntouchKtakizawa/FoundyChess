import { ArrowRight } from 'lucide-react'
import { Link } from 'react-router'
import { Section } from '@/components/ui'

export interface Step {
  to: string
  title: string
  note: string
}

/** Things to practise that need no games of your own. */
export function NextUp({ steps, title }: { steps: Step[]; title: string }) {
  return (
    <Section title={title}>
      <ul className="grid gap-x-6 border-t border-line sm:grid-cols-2">
        {steps.map((step) => (
          <li key={step.to} className="border-b border-line">
            <Link to={step.to} className="group flex min-h-12 items-center justify-between gap-3 py-1.5">
              <span className="min-w-0">
                <span className="block text-sm font-medium group-hover:text-accent-text">{step.title}</span>
                <span className="block text-[0.8125rem] text-muted">{step.note}</span>
              </span>
              <ArrowRight size={15} aria-hidden className="shrink-0 text-muted" />
            </Link>
          </li>
        ))}
      </ul>
    </Section>
  )
}
