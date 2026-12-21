import { ArrowRight } from 'lucide-react'
import { Link } from 'react-router'
import { Badge, Card, IconTile } from '@/components/ui'
import type { Step } from './types'

/** Recommended practice, each tile in the colour of its section. Everything here comes from what is waiting in your data. */
export function TrainNext({ steps, title, eyebrow }: { steps: Step[]; title: string; eyebrow?: string }) {
  return (
    <Card title={title} eyebrow={eyebrow}>
      <ul className="stagger grid gap-2.5 sm:grid-cols-2">
        {steps.map((step) => (
          <li key={step.id} className="sm:[&:last-child:nth-child(odd)]:col-span-2">
            <Link to={step.to} className="group panel-well flex h-full min-h-[4.5rem] items-center gap-3 p-3 transition-[border-color,transform] duration-150 hover:-translate-y-0.5 hover:border-accent/60">
              <IconTile icon={step.icon} hue={step.hue} size="lg" />
              <span className="min-w-0 flex-1">
                <span className="block text-sm leading-snug font-semibold">{step.title}</span>
                <span className="block text-[0.8125rem] leading-snug text-muted">{step.note}</span>
              </span>
              <span className="flex flex-col items-end gap-1.5">
                {step.minutes && <Badge>about {step.minutes} min</Badge>}
                <ArrowRight size={16} aria-hidden className="text-faint transition-transform group-hover:translate-x-0.5 group-hover:text-accent-text" />
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </Card>
  )
}
